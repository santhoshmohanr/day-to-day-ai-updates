use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ProviderTestResponse {
    pub success: bool,
    pub provider: String,
    pub model: String,
    pub authentication_valid: Option<bool>,
    pub model_available: Option<bool>,
    pub message: String,
}
