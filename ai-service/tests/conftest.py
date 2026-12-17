import os

# Tests use a fixed key so they don't depend on a developer's .env file.
os.environ["INTERNAL_API_KEY"] = "test-internal-key-123456"
os.environ["APP_ENV"] = "test"
