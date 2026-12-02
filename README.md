AI Agent
A personal AI assistant built with Node.js, OpenAI, persistent memory, and conversation history.
Overview
AI Agent is a command-line AI assistant designed to be expandable over time. The project began as a simple chatbot and has evolved into a memory-enabled assistant capable of:
    • Conversational AI using OpenAI
    • Long-term memory storage
    • Memory search, update, and deletion
    • Short-term conversation history
    • Persistent storage using JSON
    • Modular architecture for future expansion
The long-term goal is to create a flexible AI assistant platform that can grow into a web application and eventually support additional AI skills and services.

Current Features (v0.5)
OpenAI Integration
    • Uses the OpenAI API
    • Configurable model selection via environment variables
    • Input validation
    • API timeout protection
    • Error handling and graceful recovery
Long-Term Memory
The agent can store information permanently.
Examples:
remember my favorite guitar is my PRS
remember my wife's name is Gail
Stored memories are written to:
data/memory.json

Memory Categories (v0.5)
Each memory is assigned to one of five categories: general, personal, preferences, projects, or notes. Memories saved without an explicit category default to general, and older memories without a category are treated as general.

Examples:
remember in personal: my wife's name is Gail
from memory in personal: wife's name
list memories in personal
update in preferences: favorite amp to Spark 2
forget in preferences: favorite amp

Category names are case-insensitive. Existing unscoped recall, update, and forget commands continue to search across all categories.
Memory Retrieval
Examples:
do you remember favorite guitar
from memory wife's name
Memory Updates
Examples:
update my favorite guitar to PRS Custom 24
Memory Deletion
Examples:
forget favorite guitar
Safety checks prevent accidental deletion of large portions of memory.
Conversation History (v0.4)
The agent maintains short-term conversation context during the current session.
Example:
You: My grandson Hunter likes Fortnite.

You: What game did I just mention?

AI: Fortnite.

You: What is my grandson's name?

AI: Hunter.
Conversation history is maintained in memory while the application is running and is automatically reset when the application exits.

Project Structure
ai-agent/
│
├── data/
│   └── memory.json
│
├── src/
│   ├── agent/
│   │   └── router.js
│   │
│   ├── ai/
│   │   └── openai.js
│   │
│   └── memory/
│       └── memory.js
│
├── index.js
├── package.json
├── .env
├── .gitignore
└── README.md

Installation
Clone the repository:
git clone https://github.com/JetPilot26/ai-agent.git
cd ai-agent
Install dependencies:
npm install
Create a .env file:
OPENAI_API_KEY=your_api_key_here
OPENAI_MODEL=gpt-4.1-mini

Running the Agent
Start the application:
node index.js
Example session:
You: remember my favorite amp is Spark 2

AI:
Memory saved.

You: do you remember favorite amp

AI:
I found this in memory: my favorite amp is Spark 2
Exit:
exit
or
Ctrl+C

## Daily Health Tip Email

Configure these entries in the local `.env` file (never commit or share the app password):

```env
SMTP_EMAIL=ka3life04@gmail.com
SMTP_APP_PASSWORD=your-gmail-app-password
DAILY_EMAIL_TO=ka4life04@yahoo.com
```

Send one email manually with `npm run daily:email`. This generates a fresh health tip using the OpenAI API, fetches AI news from the previous 24 hours, and fetches stock news for configured tickers (ADM, AMCR, ARCC, CLX, ET, GIS, HRL, MO, O, PCF, PFE, SCL, SDIV, UPS, VZ) from the previous 24 hours. The email is sent through Gmail SMTP over STARTTLS with a styled HTML layout and a plain-text alternative.

The email contains three clearly separated sections:
- **Health Tip** — a short, practical daily health tip
- **AI News** — up to 6 stories published in the previous 24 hours, each with title, summary, source, timestamp, and link
- **Stock News** — one story per ticker from the previous 24 hours (max 3 lines each), with title, summary, source, timestamp, and link

Configure Windows Task Scheduler to run `npm run daily:email` daily at 8:00 AM and select **Run whether user is logged on or not**. Windows requires its account password when saving that task; enter it only in Task Scheduler.

Security note: `.env` is gitignored; keep its filesystem permissions limited to your Windows account. The Gmail app password is a secret and must never be logged or committed.

Security Features
Implemented
    • API key stored in .env
    • .env excluded via .gitignore
    • Input validation
    • Error handling
    • Corruption protection for memory.json
    • Memory file auto-creation
    • Safe update and delete operations
    • Category validation and legacy-memory defaults
    • OpenAI timeout handling
Planned
    • SQLite database support
    • User authentication
    • Web interface
    • Encrypted storage
    • Cloud deployment
    • AI skills/plugins

Version History
v0.1
    • Initial OpenAI integration
    • Basic command-line interface
v0.2
    • Persistent memory system
    • Memory search functionality
v0.3
    • Improved error handling
    • Security hardening
    • Memory validation
    • Safer update and delete logic
v0.4
    • Conversation history
    • Context-aware AI responses
    • Improved routing logic
    • Enhanced memory interaction
v0.5
    • Memory categories with backward-compatible general defaults

Future Roadmap
v0.5
    • Favorites
    • Notes
    • Projects
    • Personal information
v0.6
    • Web-based chat interface
v0.7
    • AI skills framework
v1.0
    • Full personal AI assistant platform

Author
Ron
Built as a personal AI assistant project and learning platform for AI, software development, and future passive-income opportunities.

## Automated Tests

The offline regression suite covers CLI input handling, categorized memory save, lookup, listing, update, and deletion, legacy records, and conversation history. Tests use temporary storage, a dummy API key, and a local API stub; they do not call OpenAI or read the repository's `data/` directory.

Build and run the test container:

```sh
docker build -f Dockerfile.test -t ai-agent-tests .
docker run --rm --network=none --read-only \
  --tmpfs /tmp:rw,nosuid,nodev,noexec,size=16m \
  --cap-drop=ALL --security-opt=no-new-privileges \
  ai-agent-tests
```

The test image installs locked dependencies with lifecycle scripts disabled, runs as the unprivileged `node` user, and excludes `.env` files and `data/` from the build context.