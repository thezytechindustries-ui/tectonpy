import random
import string
from flask import Flask, render_template, request, redirect, url_for
from flask_socketio import SocketIO, join_room, emit

app = Flask(__name__)
app.config['SECRET_KEY'] = 'tectonpy-secret-key'
socketio = SocketIO(app, cors_allowed_origins="*")

# Structure: { server_id: { "game": game_type, "players": { sid: username } } }
active_servers = {}
MAX_PLAYERS = 5

def get_game_counts():
    """Calculates total active players per game type for the lobby."""
    counts = {'builder_sandbox': 0, 'racer3d': 0, 'sword_fight': 0}
    for srv in active_servers.values():
        g = srv['game']
        if g in counts:
            counts[g] += len(srv['players'])
    return counts

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/play')
def play_game():
    game_type = request.args.get('game_type', 'builder_sandbox')
    username = request.args.get('user', 'Guest').strip() or f"Guest_{random.randint(100,999)}"
    
    if game_type not in ['builder_sandbox', 'racer3d', 'sword_fight']:
        return redirect(url_for('index'))

    target_server = None
    for srv_id, srv in active_servers.items():
        if srv['game'] == game_type and len(srv['players']) < MAX_PLAYERS:
            target_server = srv_id
            break

    if not target_server:
        target_server = ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))
        active_servers[target_server] = {
            "game": game_type,
            "players": {}
        }

    return redirect(url_for('game_page', server_id=target_server, user=username))

@app.route('/game/<server_id>')
def game_page(server_id):
    if server_id not in active_servers:
        return redirect(url_for('index'))
    
    username = request.args.get('user', 'Player')
    game_type = active_servers[server_id]['game']
    
    return render_template('game.html', server_id=server_id, game_type=game_type, username=username)

@socketio.on('connect')
def handle_connect():
    emit('lobby_update', get_game_counts())

@socketio.on('join_game')
def handle_join(data):
    server_id = data.get('server_id')
    username = data.get('username', 'Player')
    
    if server_id not in active_servers:
        emit('error', {'message': 'Server closed.'})
        return
        
    srv = active_servers[server_id]
    join_room(server_id)
    srv['players'][request.sid] = username
    
    emit('player_joined', {
        'sid': request.sid,
        'username': username,
        'player_count': len(srv['players'])
    }, room=server_id)
    
    emit('lobby_update', get_game_counts(), broadcast=True)

@socketio.on('player_action')
def handle_action(data):
    server_id = data.get('server_id')
    emit('game_update', {
        'sid': request.sid,
        'action_data': data.get('action_data')
    }, room=server_id, include_self=False)

@socketio.on('disconnect')
def handle_disconnect():
    for srv_id, srv in list(active_servers.items()):
        if request.sid in srv['players']:
            username = srv['players'].pop(request.sid)
            emit('player_left', {
                'sid': request.sid,
                'username': username,
                'player_count': len(srv['players'])
            }, room=srv_id)
            
            if len(srv['players']) == 0:
                del active_servers[srv_id]
            
            emit('lobby_update', get_game_counts(), broadcast=True)
            break

if __name__ == '__main__':
    # For production hosting (Render/Railway/etc.)
    import os
    port = int(os.environ.get("PORT", 5001))
    socketio.run(app, host='0.0.0.0', port=port, debug=False)