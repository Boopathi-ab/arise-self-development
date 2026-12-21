from flask import Flask, render_template, request, jsonify
import sqlite3
import json
from datetime import date, timedelta
from pathlib import Path

app = Flask(__name__)

# ============================================================
# CONFIGURATION
# ============================================================

DATABASE = Path(__file__).resolve().parent / "arise.db"

MAX_PLAYERS = 3

MAX_PLAYER_NAME_LENGTH = 20


# ============================================================
# DATABASE CONNECTION
# ============================================================

def connect_db():

    db = sqlite3.connect(DATABASE, timeout=10)

    db.row_factory = sqlite3.Row

    return db


def initialize_database():

    with connect_db() as db:

        db.execute("""
            CREATE TABLE IF NOT EXISTS players (

                id INTEGER PRIMARY KEY AUTOINCREMENT,

                name TEXT UNIQUE NOT NULL,

                data TEXT NOT NULL

            )
        """)

        db.commit()


initialize_database()


# ============================================================
# DATE HELPERS
# ============================================================

def today_string():

    return str(date.today())


def yesterday_date():

    return date.today() - timedelta(days=1)


# ============================================================
# MISSIONS
# ============================================================

MISSIONS = [

    {
        "id": 1,
        "name": "Daily Movement",
        "description": "Complete a comfortable physical activity session.",
        "xp": 50,
        "icon": "⚡"
    },

    {
        "id": 2,
        "name": "Study Session",
        "description": "Focus on your studies for one hour.",
        "xp": 30,
        "icon": "📚"
    },

    {
        "id": 3,
        "name": "Reading Time",
        "description": "Read something useful for 20 minutes.",
        "xp": 20,
        "icon": "📖"
    },

    {
        "id": 4,
        "name": "Communication",
        "description": "Practice communication skills.",
        "xp": 25,
        "icon": "🎙️"
    },

    {
        "id": 5,
        "name": "Personal Goal",
        "description": "Complete one meaningful personal task.",
        "xp": 30,
        "icon": "🎯"
    }

]


# ============================================================
# STORE ITEMS
# ============================================================

ITEMS = [

    {
        "id": "shadow_blade",
        "name": "Shadow Blade",
        "description": "A legendary cosmetic weapon.",
        "price": 200,
        "icon": "⚔️",
        "rarity": "LEGENDARY"
    },

    {
        "id": "phantom_shield",
        "name": "Phantom Shield",
        "description": "A mysterious fantasy shield.",
        "price": 150,
        "icon": "🛡️",
        "rarity": "EPIC"
    },

    {
        "id": "monarch_crown",
        "name": "Monarch Crown",
        "description": "A symbol of achievement.",
        "price": 500,
        "icon": "👑",
        "rarity": "MYTHIC"
    },

    {
        "id": "energy_core",
        "name": "Energy Core",
        "description": "A rare fantasy collectible.",
        "price": 100,
        "icon": "🔮",
        "rarity": "RARE"
    },

    {
        "id": "shadow_wings",
        "name": "Shadow Wings",
        "description": "A cosmetic symbol of progress.",
        "price": 300,
        "icon": "🪽",
        "rarity": "EPIC"
    },

    {
        "id": "gold_medal",
        "name": "Golden Medal",
        "description": "A medal for dedicated players.",
        "price": 250,
        "icon": "🏅",
        "rarity": "RARE"
    }

]


# ============================================================
# DEFAULT PLAYER
# ============================================================

def create_player(name):

    return {

        "name": name,

        "level": 1,

        "xp": 0,

        "next_xp": 500,

        "total_xp": 0,

        "rank": "E",

        "completed": [],

        "completed_date": today_string(),

        "strength": 10,

        "stamina": 10,

        "focus": 10,

        "discipline": 10,

        "consistency": 10,

        "inventory": [],

        "equipped": [],

        "achievements": [],

        "currentStreak": 0,

        "last_active": "",

        "created": today_string(),

        "soundEnabled": True,

        "voiceEnabled": True

    }


# ============================================================
# PLAYER NORMALIZATION
# ============================================================

def normalize_player(player):

    if not isinstance(player, dict):

        return None

    defaults = create_player(
        player.get("name", "Player")
    )

    normalized = {
        **defaults,
        **player
    }

    normalized["level"] = max(
        1,
        int(normalized.get("level", 1))
    )

    normalized["xp"] = max(
        0,
        int(normalized.get("xp", 0))
    )

    normalized["next_xp"] = max(
        1,
        int(normalized.get("next_xp", 500))
    )

    normalized["total_xp"] = max(
        0,
        int(normalized.get("total_xp", 0))
    )

    normalized["currentStreak"] = max(
        0,
        int(normalized.get("currentStreak", 0))
    )

    normalized["completed"] = [
        int(item)
        for item in normalized.get("completed", [])
        if str(item).isdigit()
    ]

    normalized["inventory"] = list(
        normalized.get("inventory", [])
    )

    normalized["equipped"] = list(
        normalized.get("equipped", [])
    )

    normalized["achievements"] = list(
        normalized.get("achievements", [])
    )

    attributes = [
        "strength",
        "stamina",
        "focus",
        "discipline",
        "consistency"
    ]

    for attribute in attributes:

        normalized[attribute] = max(
            0,
            int(normalized.get(attribute, 10))
        )

    normalized["soundEnabled"] = (
        normalized.get("soundEnabled") is not False
    )

    normalized["voiceEnabled"] = (
        normalized.get("voiceEnabled") is not False
    )

    return normalized


# ============================================================
# RANK SYSTEM
# ============================================================

def get_rank(level):

    if level <= 10:
        return "E"

    if level <= 20:
        return "D"

    if level <= 30:
        return "C"

    if level <= 40:
        return "B"

    if level <= 50:
        return "A"

    return "S"


# ============================================================
# LEVEL SYSTEM
# ============================================================

def update_level(player):

    while player["xp"] >= player["next_xp"]:

        player["xp"] -= player["next_xp"]

        player["level"] += 1

        player["next_xp"] = player["level"] * 500

    player["rank"] = get_rank(
        player["level"]
    )


# ============================================================
# DATABASE SAVE
# ============================================================

def save_to_db(name, player):

    with connect_db() as db:

        db.execute(

            """
            UPDATE players
            SET data = ?
            WHERE name = ?
            """,

            (
                json.dumps(player),
                name.lower()
            )

        )

        db.commit()


# ============================================================
# DATABASE LOAD
# ============================================================

def load_from_db(name):

    with connect_db() as db:

        row = db.execute(

            """
            SELECT data
            FROM players
            WHERE name = ?
            """,

            (name.lower(),)

        ).fetchone()

    if not row:

        return None

    try:

        player = json.loads(row["data"])

        return normalize_player(player)

    except (json.JSONDecodeError, TypeError):

        return None


# ============================================================
# DAILY RESET
# ============================================================

def refresh_daily_progress(player):

    today = today_string()

    if player.get("completed_date") == today:

        return False

    # Only reset daily missions here.
    # Streak is updated when the player completes
    # their first mission of the new day.

    player["completed"] = []

    player["completed_date"] = today

    save_to_db(
        player["name"],
        player
    )

    return True


# ============================================================
# STREAK SYSTEM
# ============================================================

def update_streak(player):

    today = date.today()

    today_text = str(today)

    yesterday_text = str(
        yesterday_date()
    )

    last_active = player.get(
        "last_active",
        ""
    )

    # Already active today.
    # Do not increase streak multiple times.

    if last_active == today_text:

        return

    # Consecutive active day.

    if last_active == yesterday_text:

        player["currentStreak"] += 1

    else:

        # First activity or broken streak.

        player["currentStreak"] = 1

    player["last_active"] = today_text


# ============================================================
# ACHIEVEMENT SYSTEM
# ============================================================

def update_achievements(player):

    achievements = player["achievements"]

    completed_ids = set(
        player["completed"]
    )

    all_mission_ids = {
        mission["id"]
        for mission in MISSIONS
    }

    conditions = {

        "first_mission":
            player["total_xp"] > 0,

        "level_five":
            player["level"] >= 5,

        "seven_day_streak":
            player["currentStreak"] >= 7,

        "rank_a":
            player["rank"] == "A",

        "daily_master":
            all_mission_ids.issubset(completed_ids)

    }

    for achievement, unlocked in conditions.items():

        if unlocked and achievement not in achievements:

            achievements.append(achievement)


# ============================================================
# PLAYER VALIDATION
# ============================================================

def get_player_name(data):

    if not isinstance(data, dict):

        return ""

    name = data.get("player_id", "")

    if not isinstance(name, str):

        return ""

    return name.strip().lower()


# ============================================================
# HOME
# ============================================================

@app.route("/")
def home():

    return render_template("index.html")


# ============================================================
# REGISTER OR LOGIN
# ============================================================

@app.route("/api/register", methods=["POST"])
def register():

    data = request.get_json(silent=True) or {}

    name = data.get("name", "")

    if not isinstance(name, str):

        return jsonify({
            "error": "Invalid player name."
        }), 400

    name = name.strip()

    if not name:

        return jsonify({
            "error": "Enter a player name."
        }), 400

    if len(name) > MAX_PLAYER_NAME_LENGTH:

        return jsonify({
            "error": "Name must be 20 characters or less."
        }), 400

    if not name.isprintable():

        return jsonify({
            "error": "Player name contains invalid characters."
        }), 400

    player_id = name.lower()

    with connect_db() as db:

        existing = db.execute(

            """
            SELECT data
            FROM players
            WHERE name = ?
            """,

            (player_id,)

        ).fetchone()

        if existing:

            player = normalize_player(
                json.loads(existing["data"])
            )

            refresh_daily_progress(player)

            return jsonify(player)

        count = db.execute(
            "SELECT COUNT(*) FROM players"
        ).fetchone()[0]

        if count >= MAX_PLAYERS:

            return jsonify({

                "error":
                    "PLAYER DATABASE FULL. Maximum 3 players allowed."

            }), 403

        player = create_player(name)

        db.execute(

            """
            INSERT INTO players (name, data)
            VALUES (?, ?)
            """,

            (
                player_id,
                json.dumps(player)
            )

        )

        db.commit()

    return jsonify(player)


# ============================================================
# LOAD PLAYER
# ============================================================

@app.route("/api/player/<player_id>")
def get_player(player_id):

    player = load_from_db(player_id)

    if not player:

        return jsonify({
            "error": "Player not found."
        }), 404

    refresh_daily_progress(player)

    return jsonify(player)


# ============================================================
# ALL PLAYERS
# ============================================================

@app.route("/api/players")
def get_players():

    result = []

    with connect_db() as db:

        rows = db.execute(

            """
            SELECT name, data
            FROM players
            ORDER BY id
            """

        ).fetchall()

        for row in rows:

            try:

                player = normalize_player(
                    json.loads(row["data"])
                )

                result.append({

                    "name": player["name"],

                    "level": player["level"],

                    "rank": player["rank"],

                    "xp": player["xp"]

                })

            except (json.JSONDecodeError, TypeError):

                continue

    return jsonify(result)


# ============================================================
# DATABASE INFORMATION
# ============================================================

@app.route("/api/database")
def database_info():

    with connect_db() as db:

        count = db.execute(
            "SELECT COUNT(*) FROM players"
        ).fetchone()[0]

    return jsonify({

        "name": "ARISE PLAYER DATABASE",

        "registered": count,

        "maximum": MAX_PLAYERS,

        "available": max(
            0,
            MAX_PLAYERS - count
        )

    })


# ============================================================
# MISSIONS
# ============================================================

@app.route("/api/missions")
def get_missions():

    return jsonify(MISSIONS)


# ============================================================
# SAVE PLAYER PROGRESS
# ============================================================

@app.route("/api/save", methods=["POST"])
def save_progress():

    data = request.get_json(silent=True) or {}

    name = get_player_name(data)

    progress = data.get("progress")

    if not name or not isinstance(progress, dict):

        return jsonify({
            "error": "Invalid save data."
        }), 400

    existing = load_from_db(name)

    if not existing:

        return jsonify({
            "error": "Player not found."
        }), 404

    # Ensure player identity cannot be changed.

    progress["name"] = existing["name"]

    try:

        progress = normalize_player(progress)

        save_to_db(name, progress)

    except (ValueError, TypeError) as error:

        return jsonify({
            "error": f"Unable to save player: {error}"
        }), 400

    return jsonify({

        "success": True,

        "message": "PROGRESS SAVED"

    })


# ============================================================
# COMPLETE MISSION
# ============================================================

@app.route("/api/complete", methods=["POST"])
def complete_mission():

    data = request.get_json(silent=True) or {}

    name = get_player_name(data)

    try:

        mission_id = int(
            data.get("mission_id")
        )

    except (ValueError, TypeError):

        return jsonify({
            "error": "Invalid mission ID."
        }), 400

    if not name:

        return jsonify({
            "error": "Invalid player."
        }), 400

    player = load_from_db(name)

    if not player:

        return jsonify({
            "error": "Player not found."
        }), 404

    # Reset daily missions if necessary.

    refresh_daily_progress(player)

    mission = next(

        (
            mission
            for mission in MISSIONS
            if mission["id"] == mission_id
        ),

        None

    )

    if not mission:

        return jsonify({
            "error": "Mission not found."
        }), 404

    if mission_id in player["completed"]:

        return jsonify({

            "error":
                "Mission already completed today."

        }), 400

    # Add mission to completed list.

    player["completed"].append(
        mission_id
    )

    # Add experience.

    earned_xp = mission["xp"]

    player["xp"] += earned_xp

    player["total_xp"] += earned_xp

    # Update streak only on the first mission
    # completed on a particular day.

    update_streak(player)

    # Update level and rank.

    update_level(player)

    # Update achievements.

    update_achievements(player)

    # Save final player state.

    save_to_db(
        name,
        player
    )

    return jsonify({

        "message": "MISSION COMPLETED",

        "earned_xp": earned_xp,

        "player": player

    })


# ============================================================
# STORE PURCHASE
# ============================================================

@app.route("/api/buy", methods=["POST"])
def buy_item():

    data = request.get_json(silent=True) or {}

    name = get_player_name(data)

    item_id = data.get("item_id")

    if not name:

        return jsonify({
            "error": "Invalid player."
        }), 400

    player = load_from_db(name)

    if not player:

        return jsonify({
            "error": "Player not found."
        }), 404

    item = next(

        (
            item
            for item in ITEMS
            if item["id"] == item_id
        ),

        None

    )

    if not item:

        return jsonify({
            "error": "Item not found."
        }), 404

    if item_id in player["inventory"]:

        return jsonify({
            "error": "Already owned."
        }), 400

    if player["total_xp"] < item["price"]:

        return jsonify({
            "error": "Not enough lifetime XP."
        }), 400

    # Deduct spendable lifetime XP.

    player["total_xp"] -= item["price"]

    player["inventory"].append(
        item_id
    )

    save_to_db(
        name,
        player
    )

    return jsonify({

        "message": "ITEM UNLOCKED",

        "player": player

    })


# ============================================================
# EQUIP ITEM
# ============================================================

@app.route("/api/equip", methods=["POST"])
def equip_item():

    data = request.get_json(silent=True) or {}

    name = get_player_name(data)

    item_id = data.get("item_id")

    if not name:

        return jsonify({
            "error": "Invalid player."
        }), 400

    player = load_from_db(name)

    if not player:

        return jsonify({
            "error": "Player not found."
        }), 404

    if item_id not in player["inventory"]:

        return jsonify({
            "error": "Item not owned."
        }), 400

    if item_id in player["equipped"]:

        player["equipped"].remove(item_id)

        message = "ITEM UNEQUIPPED"

    else:

        player["equipped"].append(item_id)

        message = "ITEM EQUIPPED"

    save_to_db(
        name,
        player
    )

    return jsonify({

        "message": message,

        "player": player

    })


# ============================================================
# STORE ITEMS
# ============================================================

@app.route("/api/store")
def get_store():

    return jsonify(ITEMS)


# ============================================================
# WORKOUT GENERATOR
# ============================================================

@app.route("/api/workout", methods=["POST"])
def workout():

    data = request.get_json(silent=True) or {}

    experience = data.get(
        "experience",
        "beginner"
    )

    plans = {

        "beginner": [

            "5 minutes comfortable warm-up",

            "10 minutes easy walking",

            "Wall push-ups – 2 comfortable sets",

            "Bodyweight squats – 2 comfortable sets",

            "Gentle stretching"

        ],

        "intermediate": [

            "5 minutes warm-up",

            "Comfortable brisk walking",

            "Bodyweight squats – 2 sets",

            "Incline push-ups – 2 sets",

            "Gentle stretching"

        ],

        "recovery": [

            "Easy walking if comfortable",

            "Gentle mobility exercises",

            "Relaxation and stretching",

            "Take adequate rest"

        ]

    }

    if experience not in plans:

        experience = "beginner"

    return jsonify({

        "workout": plans[experience],

        "note":
            "Adjust activities to your comfort. Rest when needed."

    })


# ============================================================
# HEALTH CHECK
# ============================================================

@app.route("/api/health")
def health_check():

    try:

        with connect_db() as db:

            db.execute(
                "SELECT 1"
            )

        return jsonify({

            "status": "ONLINE",

            "application": "ARISE SYSTEM",

            "version": "5.0"

        })

    except sqlite3.Error:

        return jsonify({

            "status": "OFFLINE",

            "application": "ARISE SYSTEM"

        }), 500


# ============================================================
# ERROR HANDLERS
# ============================================================

@app.errorhandler(404)
def not_found(error):

    if request.path.startswith("/api/"):

        return jsonify({
            "error": "API endpoint not found."
        }), 404

    return error


@app.errorhandler(500)
def internal_error(error):

    app.logger.exception(
        "ARISE INTERNAL SERVER ERROR"
    )

    return jsonify({

        "error":
            "Internal server error. Check the Flask terminal."

    }), 500


# ============================================================
# RUN APPLICATION
# ============================================================

if __name__ == "__main__":

    app.run(
        debug=True,
        host="127.0.0.1",
        port=5000
    )