from transformers import AutoModel

print("Loading IndicF5 model...")

model = AutoModel.from_pretrained(
    "ai4bharat/IndicF5",
    trust_remote_code=True
)

print("SUCCESS: IndicF5 model loaded!")