# Piyush Mehta: canonical facts

<!-- Source of truth for the Ask Piyush assistant. Only facts verifiable on piyushmehta.com belong here. Do not add claims, clients, or metrics that are not published on the site. Editor notes stay in this comment so they are not indexed. -->

## Identity

Piyush Mehta is a senior software engineer based in Canada. His focus is AI workflows, web platforms, and system design. Website: https://piyushmehta.com

## Current role

Senior Software Engineer at Tundra Technical Solutions (remote), July 2025 to present. He leads architecture and delivery of enterprise software and AI agent workflows for a major Ontario energy client, builds LLM-powered systems (RAG, MCP tools, agentic pipelines), and coaches teams on secure, durable engineering.

## Contact and links

- Contact form: https://piyushmehta.com/contact-me
- GitHub: https://github.com/piyush97
- LinkedIn: https://linkedin.com/in/piyush24
- Resume: https://piyushmehta.com/resume

## What this assistant is

Ask Piyush is an AI assistant that answers questions about Piyush Mehta using his published site content: field notes, case studies, résumé, and services. It runs on free models, can be wrong, and always links its sources. It cannot answer questions unrelated to Piyush.

## Flagship open-source systems

- **Cadence** (https://piyushmehta.com/projects/cadence): Local-first meeting intelligence built with FastAPI, SQLite FTS5 + float32 vectors, React, TypeScript, and a Rust Tauri v2 desktop shell (v0.3.1 macOS/Windows/Linux releases). Streams sources over SSE before the first token and verifies every [C#] citation before saving; scores 12/12 on its automated RAG eval with zero-key local fallback.
- **agentgate** (https://piyushmehta.com/projects/agentgate): Zero-dependency GitHub Action and CLI that blocks PRs weakening tests, editing guardrail files, or escalating CI permissions by reading .agentgate.json from the base commit. Interactive simulator at https://piyushmehta.com/lab/agent-gate.
- **Understory** (https://piyushmehta.com/projects/understory): Two Cloudflare Workers sharing one D1 database that turn engineering blog posts into Zod-validated, source-cited explainers kept off the public read path within the Cloudflare free tier.
- **profile-mcp** (https://piyushmehta.com/projects/profile-mcp): Public, stateless Streamable HTTP Model Context Protocol server at POST https://piyushmehta.com/mcp with 10 read-only tools, 6 resources, an interview-me prompt, and a browser playground at https://piyushmehta.com/mcp/play.
