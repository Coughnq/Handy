/**
 * Signaling Server for Hand Tracking Physics Sandbox
 * Handles WebRTC signaling via PeerJS and Socket.io fallback
 */

const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const { ExpressPeerServer } = require('peer');
const path = require('path');

const app = express();
const server = http.createServer(app);

// CORS configuration
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST']
}));

app.use(express.json());

// PeerJS server for WebRTC signaling
const peerServer = ExpressPeerServer(server, {
    debug: true,
    path: '/',
    allow_discovery: true
});

app.use('/peerjs', peerServer);

// Socket.io for fallback and room management
const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});

// Room management
const rooms = new Map();

// Generate 6-digit room code
function generateRoomCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// Socket.io connection handling
io.on('connection', (socket) => {
    console.log(`Client connected: ${socket.id}`);
    
    // Create a new room (phone side)
    socket.on('create-room', (callback) => {
        const roomCode = generateRoomCode();
        rooms.set(roomCode, {
            phoneId: socket.id,
            laptopId: null,
            created: Date.now()
        });
        socket.join(roomCode);
        socket.roomCode = roomCode;
        console.log(`Room created: ${roomCode}`);
        callback({ success: true, roomCode });
    });
    
    // Join an existing room (laptop side)
    socket.on('join-room', (roomCode, callback) => {
        const room = rooms.get(roomCode.toUpperCase());
        if (room) {
            room.laptopId = socket.id;
            socket.join(roomCode.toUpperCase());
            socket.roomCode = roomCode.toUpperCase();
            
            // Notify phone that laptop joined
            io.to(room.phoneId).emit('laptop-connected', { laptopId: socket.id });
            
            callback({ success: true, phoneId: room.phoneId });
            console.log(`Laptop joined room: ${roomCode}`);
        } else {
            callback({ success: false, error: 'Room not found' });
        }
    });
    
    // Hand data streaming (fallback when WebRTC fails)
    socket.on('hand-data', (data) => {
        if (socket.roomCode) {
            const room = rooms.get(socket.roomCode);
            if (room && room.laptopId) {
                io.to(room.laptopId).emit('hand-data', data);
            }
        }
    });
    
    // WebRTC signaling relay
    socket.on('signal', (data) => {
        if (data.to) {
            io.to(data.to).emit('signal', {
                from: socket.id,
                signal: data.signal
            });
        }
    });
    
    // Ping for latency measurement
    socket.on('ping', (timestamp, callback) => {
        callback(timestamp);
    });
    
    // Disconnect handling
    socket.on('disconnect', () => {
        console.log(`Client disconnected: ${socket.id}`);
        if (socket.roomCode) {
            const room = rooms.get(socket.roomCode);
            if (room) {
                // Notify other participant
                if (room.phoneId === socket.id && room.laptopId) {
                    io.to(room.laptopId).emit('phone-disconnected');
                } else if (room.laptopId === socket.id && room.phoneId) {
                    io.to(room.phoneId).emit('laptop-disconnected');
                }
                
                // Clean up empty rooms
                if (room.phoneId === socket.id) {
                    rooms.delete(socket.roomCode);
                }
            }
        }
    });
});

// Clean up old rooms periodically (1 hour timeout)
setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
        if (now - room.created > 3600000) {
            rooms.delete(code);
            console.log(`Room expired: ${code}`);
        }
    }
}, 60000);

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        rooms: rooms.size,
        uptime: process.uptime()
    });
});

// Get server info
app.get('/info', (req, res) => {
    res.json({
        peerPath: '/peerjs',
        socketPath: '/socket.io',
        version: '1.0.0'
    });
});

// Serve static files for phone and laptop apps
app.use('/phone', express.static(path.join(__dirname, '../phone')));
app.use('/laptop', express.static(path.join(__dirname, '../laptop/dist')));
app.use('/laptop-dev', express.static(path.join(__dirname, '../laptop')));

// Root redirect
app.get('/', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Hand Physics Sandbox</title>
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <style>
                body { 
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    height: 100vh;
                    margin: 0;
                    background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
                    color: white;
                }
                h1 { margin-bottom: 2rem; }
                .links { display: flex; gap: 2rem; flex-wrap: wrap; justify-content: center; }
                a {
                    display: block;
                    padding: 1.5rem 3rem;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white;
                    text-decoration: none;
                    border-radius: 12px;
                    font-size: 1.2rem;
                    font-weight: 600;
                    transition: transform 0.2s, box-shadow 0.2s;
                }
                a:hover {
                    transform: translateY(-3px);
                    box-shadow: 0 10px 30px rgba(102, 126, 234, 0.4);
                }
            </style>
        </head>
        <body>
            <h1>🖐️ Hand Physics Sandbox</h1>
            <div class="links">
                <a href="/phone/">📱 Phone App</a>
                <a href="/laptop-dev/">💻 Laptop App</a>
            </div>
        </body>
        </html>
    `);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`
    ╔═══════════════════════════════════════════════════════════╗
    ║         Hand Physics Sandbox - Signaling Server           ║
    ╠═══════════════════════════════════════════════════════════╣
    ║  Server running on port ${PORT}                              ║
    ║                                                           ║
    ║  Endpoints:                                               ║
    ║    • Phone App:   http://localhost:${PORT}/phone/            ║
    ║    • Laptop App:  http://localhost:${PORT}/laptop-dev/       ║
    ║    • PeerJS:      http://localhost:${PORT}/peerjs            ║
    ║    • Socket.io:   http://localhost:${PORT}/socket.io         ║
    ║    • Health:      http://localhost:${PORT}/health            ║
    ╚═══════════════════════════════════════════════════════════╝
    `);
});
