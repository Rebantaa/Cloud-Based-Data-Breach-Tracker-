# Data Breach Compliance Tracker

A cloud-based incident management system for logging data breaches, tracking regulatory notification deadlines, storing evidence, and maintaining an audit trail. Built with Flask and deployed on AWS (EC2, RDS, S3).

![Architecture](docs/architecture.png)

## Problem Statement

Organizations across healthcare, finance, retail, and cloud services face increasing regulatory pressure to respond to data breaches within strict notification windows. GDPR requires reporting within 72 hours, HIPAA within 60 days, PCI-DSS demands rapid escalation, and several US state laws impose their own timelines. Coordinating documentation, deadline tracking, evidence retention, and audit trails across these requirements is often fragmented and manual, which increases legal exposure and slows response.

This project provides a single platform to centralize breach records, auto-generate compliance deadlines, store evidence in cloud object storage, and preserve a tamper-evident audit log of every action taken on each incident.

## How It Works

1. A user logs a new breach through the dashboard, providing organization name, discovery date, affected individuals, severity, data types exposed, and applicable regulations.
2. The Flask backend stores the breach in Amazon RDS (MySQL) and auto-calculates notification deadlines based on the selected regulations (GDPR, HIPAA, PCI-DSS, CCPA, PIPEDA, SOX).
3. Users can update deadline statuses (Not Started, In Progress, Completed) as the response progresses.
4. Supporting documents (breach notices, disclosure statements) are uploaded through the dashboard and stored in an Amazon S3 bucket with server-side encryption.
5. Every meaningful action — record creation, deadline changes, file uploads — is written to an audit log linked to the breach, viewable in the detail page.

## Tech Stack

- **Backend:** Python, Flask
- **Frontend:** HTML, CSS, vanilla JavaScript
- **Database:** Amazon RDS (MySQL)
- **Object Storage:** Amazon S3 (server-side AES-256 encryption)
- **Hosting:** Amazon EC2
- **Regulations covered:** GDPR, HIPAA, PCI-DSS, CCPA, PIPEDA, SOX

## Project Structure

```
data-breach-compliance-tracker/
├── app.py                  # Flask application and API routes
├── schema.sql              # MySQL schema
├── requirements.txt        # Python dependencies
├── .env.example            # Environment variable template
├── templates/
│   └── index.html          # Single-page dashboard
├── static/
│   ├── script.js           # Frontend logic
│   └── style.css           # Styles
└── docs/
    ├── architecture.png    # System architecture diagram
    └── CIT503_Rebanta_Final_Project_Report.pdf
```

## Getting Started

### Prerequisites

- Python 3.10 or higher
- MySQL 8.0 or higher (local instance or Amazon RDS)
- An AWS account with an S3 bucket and configured credentials

### Setup

1. Clone the repository
   ```bash
   git clone https://github.com/Rebantaa/data-breach-compliance-tracker.git
   cd data-breach-compliance-tracker
   ```

2. Create a virtual environment and install dependencies
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   ```

3. Set up the database
   ```bash
   mysql -u root -p < schema.sql
   ```

4. Configure environment variables
   ```bash
   cp .env.example .env
   ```
   Then edit `.env` and fill in your database credentials and S3 bucket name.

5. Run the application
   ```bash
   python app.py
   ```
   The dashboard will be available at `http://localhost:5000`.

## Usage

- **Dashboard:** view summary statistics (total, active, pending, resolved) and the full list of breach incidents.
- **Log Breach:** create a new incident; deadlines are generated automatically for each selected regulation.
- **Regulations:** browse details of supported regulations and their notification windows.
- **Breach Detail:** review a single incident, update deadline statuses, upload evidence files, and inspect the audit log.

## License

MIT
