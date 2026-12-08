#!/usr/bin/env bash
# Asks for your OpenAI key (hidden as you paste) and saves it to .env
set -e
cd "$(dirname "$0")/.."
printf 'Paste your OpenAI API key, then press Enter: '
read -rs key
echo
key="$(printf '%s' "$key" | tr -d '[:space:]')"
if [ -z "$key" ]; then echo 'Nothing pasted. Try again.'; exit 1; fi
touch .env && chmod 600 .env
grep -v '^OPENAI_API_KEY=' .env > .env.tmp || true
echo "OPENAI_API_KEY=$key" >> .env.tmp && mv .env.tmp .env && chmod 600 .env
echo "Saved to .env (ends in ...${key: -4})"
