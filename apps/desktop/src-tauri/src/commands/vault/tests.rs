// SPDX-License-Identifier: GPL-3.0-or-later
use serde_json::{json, Value};
use tauri::{
    ipc::{CallbackFn, InvokeBody},
    test::{get_ipc_response, mock_builder, MockRuntime, INVOKE_KEY},
    webview::InvokeRequest,
    Manager, WebviewWindow, WebviewWindowBuilder,
};
use tempfile::tempdir;

use super::ActiveVault;

fn call(window: &WebviewWindow<MockRuntime>, name: &str, body: Value) -> Result<Value, Value> {
    get_ipc_response(
        window,
        InvokeRequest {
            cmd: name.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: if cfg!(windows) {
                "http://tauri.localhost"
            } else {
                "tauri://localhost"
            }
            .parse()
            .unwrap(),
            body: InvokeBody::Json(body),
            headers: Default::default(),
            invoke_key: INVOKE_KEY.to_owned(),
        },
    )
    .map(|body| body.deserialize().unwrap())
}

#[test]
fn commands_are_scoped_to_the_selected_vault_and_main_window() {
    let app = crate::configure(mock_builder())
        .build(crate::context())
        .unwrap();
    let window = WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .unwrap();
    let state = app.state::<ActiveVault>();
    let root = tempdir().unwrap();
    let other = tempdir().unwrap();
    let path = "طرح.md";
    assert!(!state.select(None).unwrap());
    assert_eq!(
        call(&window, "list_notes", json!({})),
        Err(json!({"code":"noVault"}))
    );
    assert!(state.select(Some(root.path())).unwrap());
    let revision = call(
        &window,
        "create_note",
        json!({"path":path,"markdown":"first"}),
    )
    .unwrap();
    assert!(!state.select(None).unwrap());
    assert_eq!(call(&window, "list_notes", json!({})), Ok(json!([path])));
    let save = json!({"path":path,"markdown":"updated","expectedRevision":revision});
    let next = call(&window, "save_note", save.clone()).unwrap();
    assert_eq!(
        call(&window, "save_note", save),
        Err(json!({"code":"revisionConflict"}))
    );
    assert_eq!(
        call(&window, "read_note", json!({"path":path})),
        Ok(json!({"path":path,"markdown":"updated","revision":next}))
    );
    assert_eq!(
        std::fs::read_to_string(root.path().join(path)).unwrap(),
        "updated"
    );
    assert_eq!(
        call(&window, "read_note", json!({"path":"../escape.md"})),
        Err(json!({"code":"invalidPath"}))
    );
    assert_eq!(
        call(
            &window,
            "create_note",
            json!({"path":"x.md","markdown":"private","root":"elsewhere"})
        ),
        Err(json!({"code":"invalidNote"}))
    );
    assert!(call(&window, "select_vault", json!({"path":"elsewhere"})).is_err());
    let denied = WebviewWindowBuilder::new(&app, "other", Default::default())
        .build()
        .unwrap();
    assert!(call(&denied, "list_notes", json!({})).is_err());
    assert!(state.select(Some(other.path())).unwrap());
    assert_eq!(
        call(&window, "read_note", json!({"path":path})),
        Err(json!({"code":"notFound"}))
    );
}

#[test]
fn saved_markdown_survives_a_fresh_app_session() {
    let root = tempdir().unwrap();
    let path = "طرح.md";
    let source = "---\r\ntitle: 'سلام'\r\n# keep this comment\r\n---\r\n\r\n**Hello** دنیا\r\n";
    for first in [true, false] {
        let app = crate::configure(mock_builder())
            .build(crate::context())
            .unwrap();
        let window = WebviewWindowBuilder::new(&app, "main", Default::default())
            .build()
            .unwrap();
        app.state::<ActiveVault>()
            .select(Some(root.path()))
            .unwrap();
        if first {
            let revision =
                call(&window, "create_note", json!({"path":path,"markdown":""})).unwrap();
            call(
                &window,
                "save_note",
                json!({"path":path,"markdown":source,"expectedRevision":revision}),
            )
            .unwrap();
            assert_eq!(
                std::fs::read(root.path().join(path)).unwrap(),
                source.as_bytes()
            );
        } else {
            let reopened = call(&window, "read_note", json!({"path":path})).unwrap();
            assert_eq!(reopened["markdown"], source);
        }
    }
}
