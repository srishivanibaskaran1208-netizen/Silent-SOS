# Silent SOS
### Discreet Emergency Alert and Live Location Sharing System

Silent SOS is a web-based emergency alert prototype designed to help users discreetly notify trusted contacts during emergencies. Users can trigger an SOS alert through a press-and-hold interaction, share their location, and allow trusted contacts to monitor the alert through a secure tracking link without creating an account.

The project combines discreet interaction, location sharing, contact management, and automated alert-status tracking to explore technology-driven personal safety solutions.

> [!IMPORTANT]
> **Prototype Notice:** This is a prototype and reference implementation, not a replacement for emergency services. SMS and email notifications are currently simulated. It does not contact emergency services. In India, call **112** during an actual emergency.

---

## Features

| Feature | Description |
|---|---|
| Silent SOS | Press and hold to trigger an emergency alert without sound. |
| Discreet Mode | Notes-style interface with a hidden alert trigger. |
| Live Location | Shares the latest available GPS location. |
| Trusted Contacts | Manage emergency contacts using phone numbers and email addresses. |
| Tracking Link | Token-based tracking page accessible without an account. |
| Alert Management | Track alerts through Sent, Acknowledged, and Resolved stages. |
| Auto Escalation | Simulates escalation when an alert is not acknowledged in time. |
| Dashboard | Displays alert statistics and performance metrics. |

## Technology Stack

| Component | Technologies |
|---|---|
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Authentication | JWT, bcrypt |
| Location Services | Browser Geolocation API |
| Notifications | SMS and Email (development stubs) |

## Project Structure

```text
Silent-SOS/
│
├── client/              # Frontend application
│
├── server/              # Backend application and API
│
├── silent-sos/          # Additional project implementation
│
├── index.html           # Main entry page
├── silent-sos.html      # SOS application interface
├── backendsos.json      # Backend-related JSON configuration/data
│
└── README.md            # Project documentation
```

## Getting Started

### Requirements
- Python 3.10 or higher
- PostgreSQL
- pip

### Installation

**1. Clone the repository**

```bash
git clone <YOUR_REPOSITORY_URL>
cd Silent-SOS
```

**2. Install dependencies**

```bash
python -m venv venv
```

Activate the environment:

```bash
# Windows
venv\Scripts\activate

# Linux / macOS
source venv/bin/activate
```

```bash
pip install -r requirements.txt
```

**3. Configure the database**

Create a PostgreSQL database named `silentsos` and configure the database connection and JWT secret in your `.env` file using `.env.example`.

**4. Start the backend**

```bash
uvicorn main:app --reload --port 8000
```

**5. Run the frontend**

```bash
python -m http.server 5500
```

Open `http://localhost:5500` in your browser.

API documentation: `http://localhost:8000/docs`

*Note: Run backend commands from the directory containing `main.py`. Adjust paths and configuration according to your project structure.*

## API Overview

| Method | Endpoint | Function |
|---|---|---|
| POST | `/api/signup` | User registration |
| POST | `/api/login` | User authentication |
| GET | `/api/me` | Retrieve user details |
| GET / POST | `/api/contacts` | Manage trusted contacts |
| POST | `/api/alerts` | Trigger SOS alert |
| GET | `/api/alerts` | Retrieve alert history |
| POST | `/api/alerts/{id}/location` | Update GPS location |
| POST | `/api/alerts/{id}/resolve` | Resolve an alert |
| GET | `/api/stats` | Dashboard statistics |
| GET | `/api/track/{token}` | View alert tracking |
| POST | `/api/track/{token}/acknowledge` | Acknowledge alert |

## Current Limitations

- SMS and email notifications are simulated.
- Background location tracking is restricted by browser limitations.
- Location sharing requires browser permission.
- Escalation depends on the backend running.
- No direct emergency-service integration is available.

## Future Enhancements

- Real-time SMS and email notifications.
- Reliable background location tracking.
- Improved notification delivery and retry mechanisms.
- Enhanced security and data privacy.
- Integration with supported emergency response services.

## Security

Before public deployment, configure secure environment variables, restrict allowed origins, implement API rate limiting, and review privacy requirements for handling sensitive location information.

## Project Objective

To explore how web technologies can support personal safety through discreet emergency alerts, location sharing, and trusted-contact communication.

**Silent SOS — Technology designed with personal safety in mind.**

## License

License to be added.
