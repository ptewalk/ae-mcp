use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::process::{Command, Stdio};
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

const fn binary_path() -> &'static str {
    env!("CARGO_BIN_EXE_ae-mcp")
}

async fn http_request(port: u16, raw: &str) -> String {
    let mut stream = TcpStream::connect(("127.0.0.1", port)).await.unwrap();
    stream.write_all(raw.as_bytes()).await.unwrap();
    stream.flush().await.unwrap();
    let mut resp = Vec::new();
    let _ = stream.read_to_end(&mut resp).await;
    String::from_utf8_lossy(&resp).to_string()
}

fn split_http_body(resp: &str) -> &str {
    resp.split_once("\r\n\r\n").map(|(_, b)| b).unwrap_or("")
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn mcp_stdio_and_cep_bridge_roundtrip() {
    let port: u16 = 48791;
    let mut child = Command::new(binary_path())
        .args(["serve", "--port", &port.to_string(), "--transport", "cep"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .unwrap();

    let mut stdin = child.stdin.take().unwrap();
    let stdout = child.stdout.take().unwrap();
    let mut reader = BufReader::new(stdout);

    let mut rpc = |id: u64, method: &str, params: Value| -> Value {
        let req = json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params});
        writeln!(stdin, "{req}").unwrap();
        stdin.flush().unwrap();
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        serde_json::from_str(&line).unwrap()
    };

    let init = rpc(1, "initialize", json!({"protocolVersion": "2025-03-26"}));
    assert_eq!(init["result"]["serverInfo"]["name"], "ae-mcp");
    assert_eq!(init["result"]["protocolVersion"], "2025-03-26");

    let list = rpc(2, "tools/list", json!({}));
    assert_eq!(list["result"]["tools"].as_array().unwrap().len(), 17);

    let catalog = rpc(
        6,
        "tools/call",
        json!({"name": "ae_catalog", "arguments": {"category": "motion"}}),
    );
    assert_eq!(catalog["result"]["isError"], false);
    let cat_json: Value =
        serde_json::from_str(catalog["result"]["content"][0]["text"].as_str().unwrap()).unwrap();
    assert!(cat_json["totalOperations"].as_u64().unwrap() >= 210);
    assert_eq!(cat_json["matched"].as_u64().unwrap(), 8);

    let eval_blocked = rpc(
        3,
        "tools/call",
        json!({"name": "ae_eval_script", "arguments": {"code": "1+1"}}),
    );
    assert_eq!(eval_blocked["result"]["isError"], true);

    tokio::time::sleep(Duration::from_millis(120)).await;
    let health = http_request(port, "GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n").await;
    assert!(health.starts_with("HTTP/1.1 200 OK"));

    let cep_worker = tokio::spawn(async move {
        for round in 0..2u32 {
            let poll_req = "GET /poll?session=test-cep&version=27.0.1&year=2027&project=demo.aep HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
            let poll_resp = http_request(port, poll_req).await;
            let body: Value = serde_json::from_str(split_http_body(&poll_resp)).unwrap();
            if round == 0 {
                assert!(body["bootstrap"].is_string());
            } else {
                assert!(body["bootstrap"].is_null());
            }
            let job_id = body["id"].as_str().unwrap().to_string();
            let raw_ae = json!({
                "ok": true,
                "result": {"round": round, "numItems": 3},
                "context": {"appVersion": "27.0.1", "year": 2027}
            })
            .to_string();
            let post_body = json!({
                "id": job_id,
                "sessionId": "test-cep",
                "raw": raw_ae,
                "durationMs": 4
            })
            .to_string();
            let post_req = format!(
                "POST /result HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
                post_body.len(),
                post_body
            );
            let post_resp = http_request(port, &post_req).await;
            assert!(post_resp.starts_with("HTTP/1.1 200 OK"));
        }
    });

    tokio::time::sleep(Duration::from_millis(150)).await;

    let call1 = rpc(
        4,
        "tools/call",
        json!({"name": "ae_project_info", "arguments": {}}),
    );
    assert_eq!(call1["result"]["isError"], false);
    let parsed1: Value =
        serde_json::from_str(call1["result"]["content"][0]["text"].as_str().unwrap()).unwrap();
    assert_eq!(parsed1["transport"], "cep");
    assert_eq!(parsed1["cepEvalMs"], 4);
    assert_eq!(parsed1["result"]["round"], 0);

    let call2 = rpc(
        5,
        "tools/call",
        json!({"name": "ae_project_info", "arguments": {}}),
    );
    assert_eq!(call2["result"]["isError"], false);
    let parsed2: Value =
        serde_json::from_str(call2["result"]["content"][0]["text"].as_str().unwrap()).unwrap();
    assert_eq!(parsed2["transport"], "cep");
    assert_eq!(parsed2["result"]["round"], 1);

    cep_worker.await.unwrap();
    drop(stdin);
    let _ = child.wait();
}
