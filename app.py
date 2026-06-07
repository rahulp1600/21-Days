from flask import Flask, render_template, request, redirect, url_for, session, jsonify
import sqlite3
import os

app = Flask(__name__)
app.secret_key = 'disappear21days_secret_key_x7q'

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tracker.db')


# ── DATABASE ──────────────────────────────────────────────────────────────────

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    conn.executescript('''
        CREATE TABLE IF NOT EXISTS users (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            name       TEXT NOT NULL,
            phone      TEXT UNIQUE NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS done_days (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id    INTEGER NOT NULL,
            day_number INTEGER NOT NULL,
            UNIQUE(user_id, day_number),
            FOREIGN KEY(user_id) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS logs (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id    INTEGER NOT NULL,
            day        TEXT,
            win        TEXT,
            tasks      TEXT,
            waste      TEXT,
            fix        TEXT,
            date       TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(user_id) REFERENCES users(id)
        );
    ''')
    conn.commit()
    conn.close()


# Initialise on startup
init_db()


# ── ROUTES ────────────────────────────────────────────────────────────────────

@app.route('/')
def index():
    if 'user_id' not in session:
        return redirect(url_for('auth'))
    return render_template('index.html', name=session.get('name'))


@app.route('/auth', methods=['GET', 'POST'])
def auth():
    if 'user_id' in session:
        return redirect(url_for('index'))

    error = None
    if request.method == 'POST':
        name  = request.form.get('name', '').strip()
        phone = request.form.get('phone', '').strip()

        if not phone:
            error = 'Phone number is required.'
        else:
            conn = get_db()
            user = conn.execute(
                'SELECT * FROM users WHERE phone = ?', (phone,)
            ).fetchone()

            if user:
                # Returning user — log in
                session['user_id'] = user['id']
                session['name']    = user['name']
                conn.close()
                return redirect(url_for('index'))
            else:
                # New user — need a name
                if not name:
                    error = 'Enter your name to create a new account.'
                else:
                    cur = conn.execute(
                        'INSERT INTO users (name, phone) VALUES (?, ?)', (name, phone)
                    )
                    conn.commit()
                    session['user_id'] = cur.lastrowid
                    session['name']    = name
                    conn.close()
                    return redirect(url_for('index'))

            if error:
                conn.close()

    return render_template('auth.html', error=error)


@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('auth'))


# ── API — PROGRESS ────────────────────────────────────────────────────────────

@app.route('/api/progress', methods=['GET'])
def get_progress():
    if 'user_id' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    conn = get_db()
    rows = conn.execute(
        'SELECT day_number FROM done_days WHERE user_id = ?', (session['user_id'],)
    ).fetchall()
    conn.close()
    return jsonify({'done': [r['day_number'] for r in rows]})


@app.route('/api/progress', methods=['POST'])
def toggle_progress():
    if 'user_id' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    data = request.get_json()
    day  = data.get('day')
    conn = get_db()
    existing = conn.execute(
        'SELECT id FROM done_days WHERE user_id = ? AND day_number = ?',
        (session['user_id'], day)
    ).fetchone()
    if existing:
        conn.execute(
            'DELETE FROM done_days WHERE user_id = ? AND day_number = ?',
            (session['user_id'], day)
        )
        done = False
    else:
        conn.execute(
            'INSERT INTO done_days (user_id, day_number) VALUES (?, ?)',
            (session['user_id'], day)
        )
        done = True
    conn.commit()
    conn.close()
    return jsonify({'done': done, 'day': day})


# ── API — LOGS ────────────────────────────────────────────────────────────────

@app.route('/api/logs', methods=['GET'])
def get_logs():
    if 'user_id' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    conn = get_db()
    rows = conn.execute(
        'SELECT * FROM logs WHERE user_id = ? ORDER BY created_at ASC',
        (session['user_id'],)
    ).fetchall()
    conn.close()
    return jsonify({'logs': [dict(r) for r in rows]})


@app.route('/api/logs', methods=['POST'])
def save_log():
    if 'user_id' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    data = request.get_json()
    conn = get_db()
    cur = conn.execute(
        'INSERT INTO logs (user_id, day, win, tasks, waste, fix, date) VALUES (?, ?, ?, ?, ?, ?, ?)',
        (
            session['user_id'],
            data.get('day'), data.get('win'), data.get('tasks'),
            data.get('waste'), data.get('fix'), data.get('date')
        )
    )
    conn.commit()
    log_id = cur.lastrowid
    conn.close()
    return jsonify({'id': log_id})


@app.route('/api/logs/<int:log_id>', methods=['DELETE'])
def delete_log(log_id):
    if 'user_id' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    conn = get_db()
    conn.execute(
        'DELETE FROM logs WHERE id = ? AND user_id = ?',
        (log_id, session['user_id'])
    )
    conn.commit()
    conn.close()
    return jsonify({'deleted': True})


# ── ENTRY POINT ───────────────────────────────────────────────────────────────

if __name__ == '__main__':
    app.run(debug=True, port=5500)
