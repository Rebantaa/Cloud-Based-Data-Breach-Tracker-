import os
from flask import Flask, render_template, jsonify, request
from datetime import datetime, timedelta
import mysql.connector
import boto3
from werkzeug.utils import secure_filename
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)

REGS = {
    "GDPR": {
        "name": "GDPR",
        "full": "General Data Protection Regulation",
        "hours": 72,
        "to": "Supervisory Authority",
        "desc": "Requires notification within 72 hours of becoming aware of a personal data breach."
    },
    "HIPAA": {
        "name": "HIPAA",
        "full": "HIPAA Breach Notification Rule",
        "hours": 1440,
        "to": "HHS / Affected Individuals",
        "desc": "Covered entities must notify affected individuals within 60 days."
    },
    "PCI_DSS": {
        "name": "PCI-DSS",
        "full": "Payment Card Industry Data Security Standard",
        "hours": 72,
        "to": "Card Brands / Acquiring Bank",
        "desc": "Requires rapid breach escalation involving payment card data."
    },
    "CCPA": {
        "name": "CCPA",
        "full": "California Consumer Privacy Act",
        "hours": 72,
        "to": "California Consumers / AG",
        "desc": "Consumer notification obligations apply to covered incidents involving California residents."
    },
    "PIPEDA": {
        "name": "PIPEDA",
        "full": "Personal Information Protection and Electronic Documents Act",
        "hours": 720,
        "to": "Privacy Commissioner of Canada",
        "desc": "Requires reporting as soon as feasible where there is real risk of significant harm."
    },
    "SOX": {
        "name": "SOX",
        "full": "Sarbanes-Oxley Act",
        "hours": 96,
        "to": "SEC / Board",
        "desc": "Public companies may need to disclose material incidents within a limited timeframe."
    }
}

S3_BUCKET = os.getenv("S3_BUCKET")
AWS_REGION = os.getenv("AWS_REGION", "us-east-1")

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")
DB_NAME = os.getenv("DB_NAME", "breach_tracker")

s3 = boto3.client("s3", region_name=AWS_REGION)

def get_db():
    return mysql.connector.connect(
        host=DB_HOST,
        user=DB_USER,
        password=DB_PASSWORD,
        database=DB_NAME
    )

def now_dt():
    return datetime.now()

def generate_deadlines(discovered_str, regs):
    discovered_dt = datetime.fromisoformat(discovered_str)
    deadlines = []

    for reg_code in regs:
        if reg_code in REGS:
            reg = REGS[reg_code]
            deadline_dt = discovered_dt + timedelta(hours=reg["hours"])
            deadlines.append({
                "regulation": reg_code,
                "name": reg["name"],
                "notify_to": reg["to"],
                "deadline": deadline_dt,
                "status": "Not Started"
            })

    return deadlines

def add_audit(cursor, breach_id, action):
    cursor.execute(
        "INSERT INTO audit_logs (breach_id, action, timestamp) VALUES (%s, %s, %s)",
        (breach_id, action, now_dt())
    )

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/api/regulations")
def get_regulations():
    return jsonify(REGS)

@app.route("/api/breaches")
def get_breaches():
    conn = get_db()
    cursor = conn.cursor(dictionary=True)

    cursor.execute("SELECT * FROM breaches ORDER BY discovered DESC")
    breach_rows = cursor.fetchall()

    breaches = []

    for row in breach_rows:
        breach_id = row["id"]

        cursor.execute("SELECT data_type FROM breach_data_types WHERE breach_id = %s", (breach_id,))
        data_types = [r["data_type"] for r in cursor.fetchall()]

        cursor.execute("SELECT reg_code FROM breach_regs WHERE breach_id = %s", (breach_id,))
        regs = [r["reg_code"] for r in cursor.fetchall()]

        cursor.execute("""
            SELECT id, regulation, name, notify_to, deadline, status
            FROM deadlines
            WHERE breach_id = %s
            ORDER BY deadline ASC
        """, (breach_id,))
        deadlines = cursor.fetchall()

        for d in deadlines:
            d["deadline"] = d["deadline"].isoformat()

        cursor.execute("""
            SELECT id, file_name, s3_key, uploaded_at
            FROM evidence_files
            WHERE breach_id = %s
            ORDER BY uploaded_at DESC
        """, (breach_id,))
        evidence_files = cursor.fetchall()

        for f in evidence_files:
            f["uploaded_at"] = f["uploaded_at"].isoformat()

        breaches.append({
            "id": row["id"],
            "org": row["org"],
            "discovered": row["discovered"].isoformat(),
            "affected": row["affected"],
            "severity": row["severity"],
            "status": row["status"],
            "desc": row["desc_text"],
            "dataTypes": data_types,
            "regs": regs,
            "progress": row["progress"],
            "deadlines": deadlines,
            "evidence": evidence_files
        })

    cursor.close()
    conn.close()
    return jsonify(breaches)

@app.route("/api/stats")
def get_stats():
    conn = get_db()
    cursor = conn.cursor(dictionary=True)

    cursor.execute("SELECT COUNT(*) AS total FROM breaches")
    total = cursor.fetchone()["total"]

    cursor.execute("SELECT COUNT(*) AS active FROM breaches WHERE status = 'active'")
    active = cursor.fetchone()["active"]

    cursor.execute("SELECT COUNT(*) AS resolved FROM breaches WHERE status = 'resolved'")
    resolved = cursor.fetchone()["resolved"]

    cursor.execute("SELECT COUNT(*) AS pending FROM breaches WHERE status = 'active' AND progress < 100")
    pending = cursor.fetchone()["pending"]

    cursor.close()
    conn.close()

    return jsonify({
        "total": total,
        "active": active,
        "resolved": resolved,
        "pending": pending
    })

@app.route("/api/breaches/<breach_id>/audit")
def get_breach_audit(breach_id):
    conn = get_db()
    cursor = conn.cursor(dictionary=True)

    cursor.execute("""
        SELECT action, timestamp
        FROM audit_logs
        WHERE breach_id = %s
        ORDER BY timestamp DESC
    """, (breach_id,))
    logs = cursor.fetchall()

    for log in logs:
        log["timestamp"] = log["timestamp"].isoformat()

    cursor.close()
    conn.close()
    return jsonify(logs)

@app.route("/api/deadlines/<int:deadline_id>", methods=["PUT"])
def update_deadline(deadline_id):
    data = request.get_json()
    new_status = data.get("status")

    allowed_statuses = {"Not Started", "In Progress", "Completed"}
    if new_status not in allowed_statuses:
        return jsonify({"error": "Invalid status"}), 400

    conn = get_db()
    cursor = conn.cursor(dictionary=True)

    cursor.execute("SELECT breach_id, name FROM deadlines WHERE id = %s", (deadline_id,))
    deadline_row = cursor.fetchone()

    if not deadline_row:
        cursor.close()
        conn.close()
        return jsonify({"error": "Deadline not found"}), 404

    cursor.execute(
        "UPDATE deadlines SET status = %s WHERE id = %s",
        (new_status, deadline_id)
    )

    add_audit(
        cursor,
        deadline_row["breach_id"],
        f"{deadline_row['name']} deadline status changed to {new_status}"
    )

    conn.commit()
    cursor.close()
    conn.close()

    return jsonify({"message": "Deadline updated successfully"})

@app.route("/api/breaches/<breach_id>/upload", methods=["POST"])
def upload_evidence(breach_id):
    if "file" not in request.files:
        return jsonify({"error": "No file provided"}), 400

    file = request.files["file"]

    if file.filename == "":
        return jsonify({"error": "Empty filename"}), 400

    safe_name = secure_filename(file.filename)
    timestamp = datetime.now().strftime("%Y%m%d%H%M%S")
    s3_key = f"evidence/{breach_id}/{timestamp}_{safe_name}"

    try:
        s3.upload_fileobj(
            file,
            S3_BUCKET,
            s3_key,
            ExtraArgs={"ServerSideEncryption": "AES256"}
        )
    except Exception as e:
        return jsonify({"error": f"S3 upload failed: {str(e)}"}), 500

    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
        INSERT INTO evidence_files (breach_id, file_name, s3_key, uploaded_at)
        VALUES (%s, %s, %s, %s)
    """, (breach_id, safe_name, s3_key, now_dt()))

    add_audit(cursor, breach_id, f"Evidence file uploaded: {safe_name}")

    conn.commit()
    cursor.close()
    conn.close()

    return jsonify({
        "message": "File uploaded successfully",
        "file_name": safe_name,
        "s3_key": s3_key
    }), 201

@app.route("/api/breaches", methods=["POST"])
def create_breach():
    data = request.get_json()
    regs = data.get("regs", [])
    data_types = data.get("dataTypes", [])

    conn = get_db()
    cursor = conn.cursor(dictionary=True)

    cursor.execute("SELECT COUNT(*) AS count FROM breaches")
    count = cursor.fetchone()["count"]
    breach_id = f"b{str(count + 1).zfill(3)}"

    cursor.execute("""
        INSERT INTO breaches (id, org, discovered, affected, severity, status, desc_text, progress)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
    """, (
        breach_id,
        data["org_name"],
        datetime.fromisoformat(data["discovered"]),
        data["affected"],
        data["severity"],
        "active",
        data.get("desc", ""),
        0
    ))

    for dt in data_types:
        cursor.execute(
            "INSERT INTO breach_data_types (breach_id, data_type) VALUES (%s, %s)",
            (breach_id, dt)
        )

    for reg in regs:
        cursor.execute(
            "INSERT INTO breach_regs (breach_id, reg_code) VALUES (%s, %s)",
            (breach_id, reg)
        )

    deadlines = generate_deadlines(data["discovered"], regs)

    for deadline in deadlines:
        cursor.execute("""
            INSERT INTO deadlines (breach_id, regulation, name, notify_to, deadline, status)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            breach_id,
            deadline["regulation"],
            deadline["name"],
            deadline["notify_to"],
            deadline["deadline"],
            deadline["status"]
        ))

    add_audit(cursor, breach_id, f"Breach record created for {data['org_name']}")
    add_audit(cursor, breach_id, f"{len(deadlines)} compliance deadline(s) auto-generated")

    conn.commit()
    cursor.close()
    conn.close()

    return jsonify({"message": "Breach created successfully", "id": breach_id}), 201

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
