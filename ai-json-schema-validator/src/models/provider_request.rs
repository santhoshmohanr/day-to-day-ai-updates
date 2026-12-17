use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
pub struct ProviderTestRequest {
    pub provider: String,
    pub api_key: String,
    pub model: String,
}
