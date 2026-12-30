// SPDX-License-Identifier: GPL-3.0-or-later
use axum::{body::Body, http::Request};
use tower::ServiceExt;

#[tokio::test]
async fn health_returns_ok() {
    let request = Request::get("/health").body(Body::empty()).unwrap();
    let response = server::app().oneshot(request).await.unwrap();
    assert_eq!(response.status(), 200);
}
