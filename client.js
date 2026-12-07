const socket = io();
const container = document.getElementById('game-container');
const hudStats = document.getElementById('game-hud-stats');
const bannerOverlay = document.getElementById('banner-overlay');
const bannerTitle = document.getElementById('banner-title');
const bannerSubtitle = document.getElementById('banner-subtitle');

// ==========================================
// BUILT-IN WEB AUDIO SYNTHESIZER (NO FILES NEEDED)
// ==========================================
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
let isMuted = false;

function initAudio() {
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
}

function toggleMute() {
    isMuted = !isMuted;
    document.getElementById('mute-btn').textContent = isMuted ? '🔇 Muted' : '🔊 Sound ON';
}

function playSound(type) {
    if (isMuted) return;
    initAudio();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'place') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
        osc.start(now); osc.stop(now + 0.08);
    } else if (type === 'break') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(90, now + 0.1);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now); osc.stop(now + 0.1);
    } else if (type === 'swing') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(450, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.15);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
        osc.start(now); osc.stop(now + 0.15);
    } else if (type === 'hit') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.22);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.22);
        osc.start(now); osc.stop(now + 0.22);
    } else if (type === 'crash') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(130, now);
        osc.frequency.linearRampToValueAtTime(40, now + 0.45);
        gain.gain.setValueAtTime(0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
        osc.start(now); osc.stop(now + 0.45);
    } else if (type === 'lap') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, now); // C5
        osc.frequency.setValueAtTime(659.25, now + 0.1); // E5
        osc.frequency.setValueAtTime(783.99, now + 0.2); // G5
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
        osc.start(now); osc.stop(now + 0.35);
    } else if (type === 'win') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.12);
        osc.frequency.setValueAtTime(783.99, now + 0.24);
        osc.frequency.setValueAtTime(1046.50, now + 0.36);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.7);
        osc.start(now); osc.stop(now + 0.7);
    }
}

function showBanner(title, subtitle, duration = 3000) {
    bannerTitle.textContent = title;
    bannerSubtitle.textContent = subtitle;
    bannerOverlay.style.display = 'block';
    if (duration > 0) {
        setTimeout(() => { bannerOverlay.style.display = 'none'; }, duration);
    }
}

// ==========================================
// THREE.JS CORE SETUP
// ==========================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 40, 260);

const camera = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.shadowMap.enabled = true;
container.appendChild(renderer.domElement);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(30, 50, 20);
dirLight.castShadow = true;
scene.add(dirLight);

window.addEventListener('resize', () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
});

socket.on('connect', () => {
    socket.emit('join_game', { server_id: SERVER_ID, username: USERNAME });
});

socket.on('player_joined', (data) => {
    document.getElementById('server-player-count').textContent = data.player_count;
});

socket.on('player_left', (data) => {
    document.getElementById('server-player-count').textContent = data.player_count;
    if (remotePlayers[data.sid]) {
        scene.remove(remotePlayers[data.sid]);
        delete remotePlayers[data.sid];
    }
});

const keys = {};
window.addEventListener('keydown', (e) => {
    initAudio();
    keys[e.key.toLowerCase()] = true;
});
window.addEventListener('keyup', (e) => keys[e.key.toLowerCase()] = false);
const remotePlayers = {};

// ==========================================
// GAME 1: 3D BUILDER SANDBOX
// ==========================================
let currentColor = '#e74c3c';
function setColor(color) { currentColor = color; }

if (GAME_TYPE === 'builder_sandbox') {
    document.getElementById('builder-toolbar').style.display = 'flex';
    let blockCount = 0;
    hudStats.textContent = `Blocks Placed: 0`;

    const gridHelper = new THREE.GridHelper(30, 30, 0x2c3e50, 0x7f8c8d);
    scene.add(gridHelper);

    const planeGeo = new THREE.PlaneGeometry(30, 30);
    planeGeo.rotateX(-Math.PI / 2);
    const baseplate = new THREE.Mesh(planeGeo, new THREE.MeshLambertMaterial({ color: 0x27ae60 }));
    baseplate.receiveShadow = true;
    scene.add(baseplate);

    const voxelObjects = [baseplate];
    const placedBlocks = {};

    // Glowing ghost preview cube
    const ghostCube = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 1.02, 1.02),
        new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true })
    );
    scene.add(ghostCube);

    let camAngle = Math.PI / 4;
    const camRadius = 22;

    function add3DBlock(x, y, z, colorHex, silent = false) {
        const key = `${x},${y},${z}`;
        if (placedBlocks[key]) return;

        const cube = new THREE.Mesh(
            new THREE.BoxGeometry(1, 1, 1),
            new THREE.MeshLambertMaterial({ color: colorHex })
        );
        cube.position.set(x, y, z);
        cube.castShadow = true;
        cube.receiveShadow = true;

        scene.add(cube);
        voxelObjects.push(cube);
        placedBlocks[key] = cube;
        blockCount++;
        hudStats.textContent = `Blocks Placed: ${blockCount}`;
        if (!silent) playSound('place');
    }

    function remove3DBlock(x, y, z, silent = false) {
        const key = `${x},${y},${z}`;
        const cube = placedBlocks[key];
        if (!cube) return;

        scene.remove(cube);
        const idx = voxelObjects.indexOf(cube);
        if (idx > -1) voxelObjects.splice(idx, 1);
        delete placedBlocks[key];
        blockCount = Math.max(0, blockCount - 1);
        hudStats.textContent = `Blocks Placed: ${blockCount}`;
        if (!silent) playSound('break');
    }

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    renderer.domElement.addEventListener('mousemove', (e) => {
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(voxelObjects);
        if (intersects.length > 0) {
            const hit = intersects[0];
            const pos = hit.point.clone().add(hit.face.normal.clone().multiplyScalar(0.5));
            ghostCube.position.set(
                Math.floor(pos.x) + 0.5,
                Math.max(0.5, Math.floor(pos.y) + 0.5),
                Math.floor(pos.z) + 0.5
            );
            socket.emit('player_action', {
                server_id: SERVER_ID,
                action_data: { type: 'cursor', x: ghostCube.position.x, y: ghostCube.position.y, z: ghostCube.position.z }
            });
        }
    });

    renderer.domElement.addEventListener('mousedown', (e) => {
        initAudio();
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(voxelObjects);

        if (intersects.length > 0) {
            const hit = intersects[0];
            if (e.shiftKey || e.button === 2) {
                if (hit.object !== baseplate) {
                    const { x, y, z } = hit.object.position;
                    remove3DBlock(x, y, z);
                    socket.emit('player_action', {
                        server_id: SERVER_ID,
                        action_data: { type: 'remove', x, y, z }
                    });
                }
            } else {
                const pos = hit.point.clone().add(hit.face.normal.clone().multiplyScalar(0.5));
                const bx = Math.floor(pos.x) + 0.5;
                const by = Math.max(0.5, Math.floor(pos.y) + 0.5);
                const bz = Math.floor(pos.z) + 0.5;

                add3DBlock(bx, by, bz, currentColor);
                socket.emit('player_action', {
                    server_id: SERVER_ID,
                    action_data: { type: 'add', x: bx, y: by, z: bz, color: currentColor }
                });
            }
        }
    });

    socket.on('game_update', (data) => {
        const { sid, action_data } = data;
        if (action_data.type === 'add') add3DBlock(action_data.x, action_data.y, action_data.z, action_data.color, true);
        if (action_data.type === 'remove') remove3DBlock(action_data.x, action_data.y, action_data.z, true);
        if (action_data.type === 'cursor') {
            if (!remotePlayers[sid]) {
                remotePlayers[sid] = new THREE.Mesh(
                    new THREE.BoxGeometry(1.05, 1.05, 1.05),
                    new THREE.MeshBasicMaterial({ color: 0xf1c40f, wireframe: true })
                );
                scene.add(remotePlayers[sid]);
            }
            remotePlayers[sid].position.set(action_data.x, action_data.y, action_data.z);
        }
    });

    function animateBuilder() {
        requestAnimationFrame(animateBuilder);
        if (keys['q']) camAngle -= 0.03;
        if (keys['e']) camAngle += 0.03;

        camera.position.x = Math.cos(camAngle) * camRadius;
        camera.position.z = Math.sin(camAngle) * camRadius;
        camera.position.y = 14;
        camera.lookAt(0, 2, 0);

        renderer.render(scene, camera);
    }
    animateBuilder();
}

// ==========================================
// GAME 2: CURVED 3-LAP RACER 3D WITH TREES & CRASHES
// ==========================================
else if (GAME_TYPE === 'racer3d') {
    const hint = document.getElementById('action-hint');
    hint.style.display = 'block';
    hint.textContent = 'Controls: W/Up to Gas • S/Down to Brake • A/D or Left/Right to Steer • Stay on the road & avoid trees! First to 3 Laps wins!';

    const TOTAL_LAPS = 3;
    const TRACK_LENGTH = 900;
    const ROAD_HALF_WIDTH = 9.5;
    let currentLap = 1;
    let raceFinished = false;
    hudStats.textContent = `Lap: 1 / ${TOTAL_LAPS}`;

    // Helper function that defines the curved S-bend path along Z
    function getTrackCenterX(z) {
        return Math.sin((z / TRACK_LENGTH) * Math.PI * 4) * 38;
    }

    // Ground Grass
    const grassGeo = new THREE.PlaneGeometry(800, 1600);
    grassGeo.rotateX(-Math.PI / 2);
    const grass = new THREE.Mesh(grassGeo, new THREE.MeshLambertMaterial({ color: 0x2ecc71 }));
    grass.position.set(0, -0.05, -TRACK_LENGTH / 2);
    scene.add(grass);

    // Build Curved Road Segments & Trees
    const trees = [];
    function createTree(x, z) {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 3), new THREE.MeshLambertMaterial({ color: 0x795548 }));
        trunk.position.y = 1.5;
        const leaves = new THREE.Mesh(new THREE.ConeGeometry(2.5, 6, 8), new THREE.MeshLambertMaterial({ color: 0x1e8449 }));
        leaves.position.y = 5.2;
        tree.add(trunk, leaves);
        tree.position.set(x, 0, z);
        scene.add(tree);
        trees.push({ x, z });
    }

    for (let z = 20; z >= -TRACK_LENGTH - 40; z -= 6) {
        const cx = getTrackCenterX(z);
        const roadSlice = new THREE.Mesh(
            new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2, 0.1, 6.5),
            new THREE.MeshLambertMaterial({ color: (Math.abs(z) % 12 === 0) ? 0x34495e : 0x2c3e50 })
        );
        roadSlice.position.set(cx, 0, z);
        scene.add(roadSlice);

        // Center stripe
        if (Math.abs(z) % 18 === 0) {
            const stripe = new THREE.Mesh(
                new THREE.BoxGeometry(0.4, 0.12, 3),
                new THREE.MeshBasicMaterial({ color: 0xf1c40f })
            );
            stripe.position.set(cx, 0.02, z);
            scene.add(stripe);
        }

        // Place trees alongside the curved road
        if (Math.abs(z) % 24 === 0 && z < -20 && z > -TRACK_LENGTH + 20) {
            createTree(cx - ROAD_HALF_WIDTH - 5 - (Math.abs(z) % 7), z);
            createTree(cx + ROAD_HALF_WIDTH + 5 + (Math.abs(z * 2) % 7), z);
        }
    }

    // Start / Finish Archway at z = 0
    function buildArch(zPos) {
        const cx = getTrackCenterX(zPos);
        const arch = new THREE.Group();
        const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(1, 8, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }));
        leftPillar.position.set(cx - ROAD_HALF_WIDTH, 4, zPos);
        const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(1, 8, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }));
        rightPillar.position.set(cx + ROAD_HALF_WIDTH, 4, zPos);
        const topBanner = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 1, 1.5, 1), new THREE.MeshLambertMaterial({ color: 0xe74c3c }));
        topBanner.position.set(cx, 8, zPos);
        arch.add(leftPillar, rightPillar, topBanner);
        scene.add(arch);
    }
    buildArch(0);
    buildArch(-TRACK_LENGTH);

    function createCar(colorHex) {
        const carGroup = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(2, 0.8, 4), new THREE.MeshLambertMaterial({ color: colorHex }));
        body.position.y = 0.6;
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 2), new THREE.MeshLambertMaterial({ color: 0xecf0f1 }));
        cabin.position.set(0, 1.2, -0.2);
        carGroup.add(body, cabin);
        return carGroup;
    }

    const myCar = createCar(0xe74c3c);
    scene.add(myCar);
    let speed = 0;

    function resetCarToStart(crashed = false) {
        speed = 0;
        myCar.position.set(getTrackCenterX(0), 0, 0);
        if (crashed) {
            playSound('crash');
            showBanner('💥 CRASHED!', 'You went off-track! Sent back to the start line.', 2000);
        }
    }
    resetCarToStart(false);

    socket.on('game_update', (data) => {
        const { sid, action_data } = data;
        if (action_data.type === 'race_win') {
            raceFinished = true;
            playSound('win');
            showBanner(`🏆 ${action_data.winner} WINS!`, 'Completed 3 Laps first! Resetting race in 4 seconds...', 4000);
            setTimeout(() => {
                currentLap = 1;
                raceFinished = false;
                hudStats.textContent = `Lap: 1 / ${TOTAL_LAPS}`;
                resetCarToStart(false);
            }, 4000);
            return;
        }

        if (!remotePlayers[sid]) {
            remotePlayers[sid] = createCar(0x3498db);
            scene.add(remotePlayers[sid]);
        }
        remotePlayers[sid].position.set(action_data.x, 0, action_data.z);
    });

    function animateRacer() {
        requestAnimationFrame(animateRacer);

        if (!raceFinished) {
            if (keys['w'] || keys['arrowup']) speed = Math.min(speed + 0.035, 1.8);
            else if (keys['s'] || keys['arrowdown']) speed = Math.max(speed - 0.04, -0.4);
            else speed *= 0.97;

            if (keys['a'] || keys['arrowleft']) myCar.position.x -= 0.24;
            if (keys['d'] || keys['arrowright']) myCar.position.x += 0.24;

            myCar.position.z -= speed;

            // Check off-track / tree crash
            const roadCenter = getTrackCenterX(myCar.position.z);
            if (Math.abs(myCar.position.x - roadCenter) > ROAD_HALF_WIDTH + 2.2) {
                resetCarToStart(true);
            }

            // Check Lap Completion
            if (myCar.position.z <= -TRACK_LENGTH) {
                if (currentLap < TOTAL_LAPS) {
                    currentLap++;
                    hudStats.textContent = `Lap: ${currentLap} / ${TOTAL_LAPS}`;
                    playSound('lap');
                    showBanner(`🏁 LAP ${currentLap} / ${TOTAL_LAPS}`, 'Keep pushing!', 1500);
                    myCar.position.set(getTrackCenterX(0), 0, 0);
                } else {
                    raceFinished = true;
                    playSound('win');
                    showBanner(`🏆 YOU WIN!`, `${USERNAME} finished 3 laps first!`, 4000);
                    socket.emit('player_action', {
                        server_id: SERVER_ID,
                        action_data: { type: 'race_win', winner: USERNAME }
                    });
                    setTimeout(() => {
                        currentLap = 1;
                        raceFinished = false;
                        hudStats.textContent = `Lap: 1 / ${TOTAL_LAPS}`;
                        resetCarToStart(false);
                    }, 4000);
                }
            }
        }

        camera.position.set(myCar.position.x, 5.5, myCar.position.z + 11);
        camera.lookAt(myCar.position.x, 1, myCar.position.z - 12);

        socket.emit('player_action', {
            server_id: SERVER_ID,
            action_data: { type: 'move', x: myCar.position.x, z: myCar.position.z }
        });

        renderer.render(scene, camera);
    }
    animateRacer();
}

// ==========================================
// GAME 3: 3-LIVES SWORD FIGHT SIMULATOR
// ==========================================
else if (GAME_TYPE === 'sword_fight') {
    const hint = document.getElementById('action-hint');
    hint.style.display = 'block';
    hint.textContent = 'Controls: W A S D to Move • Spacebar to Swing Sword • Knock opponents out (3 Lives each)!';

    const MAX_LIVES = 3;
    let myLives = MAX_LIVES;
    let invulnTimer = 0;
    let swingTimer = 0;

    function updateLivesHUD() {
        const hearts = '❤️'.repeat(myLives) + '🖤'.repeat(MAX_LIVES - myLives);
        hudStats.textContent = `Lives: ${hearts}`;
    }
    updateLivesHUD();

    // Arena Platform with Corner Pillars
    const arena = new THREE.Mesh(
        new THREE.BoxGeometry(30, 1, 30),
        new THREE.MeshLambertMaterial({ color: 0x95a5a6 })
    );
    arena.position.y = -0.5;
    scene.add(arena);

    const grid = new THREE.GridHelper(30, 15, 0x2c3e50, 0x7f8c8d);
    scene.add(grid);

    [[-13, -13], [13, -13], [-13, 13], [13, 13]].forEach(([px, pz]) => {
        const pillar = new THREE.Mesh(
            new THREE.CylinderGeometry(1, 1, 5, 12),
            new THREE.MeshLambertMaterial({ color: 0x7f8c8d })
        );
        pillar.position.set(px, 2.5, pz);
        scene.add(pillar);
    });

    function createAvatar(torsoColor) {
        const avatar = new THREE.Group();
        const torso = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 0.8), new THREE.MeshLambertMaterial({ color: torsoColor }));
        torso.position.y = 1.6;
        const head = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xf1c40f }));
        head.position.y = 3.1;

        const sword = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 2.8), new THREE.MeshLambertMaterial({ color: 0xecf0f1 }));
        sword.position.set(1.0, 1.8, -1.3);
        avatar.userData.sword = sword;

        avatar.add(torso, head, sword);
        return avatar;
    }

    const myPlayer = createAvatar(0x00b06f);
    myPlayer.position.set((Math.random() - 0.5) * 16, 0, (Math.random() - 0.5) * 16);
    scene.add(myPlayer);

    function respawnArena() {
        myLives = MAX_LIVES;
        updateLivesHUD();
        myPlayer.position.set((Math.random() - 0.5) * 18, 0, (Math.random() - 0.5) * 18);
        invulnTimer = 60;
    }

    socket.on('game_update', (data) => {
        const { sid, action_data } = data;

        if (action_data.type === 'hit_player' && action_data.target_sid === socket.id) {
            if (invulnTimer > 0) return;
            playSound('hit');
            myLives = Math.max(0, myLives - 1);
            updateLivesHUD();
            invulnTimer = 45;

            // Knockback push
            myPlayer.position.x = Math.max(-14, Math.min(14, myPlayer.position.x + action_data.kbX));
            myPlayer.position.z = Math.max(-14, Math.min(14, myPlayer.position.z + action_data.kbZ));

            if (myLives === 0) {
                playSound('crash');
                showBanner('💀 ELIMINATED!', `Knocked out by ${action_data.attacker}! Respawning with 3 lives...`, 3000);
                socket.emit('player_action', {
                    server_id: SERVER_ID,
                    action_data: { type: 'ko_announce', winner: action_data.attacker, loser: USERNAME }
                });
                setTimeout(respawnArena, 3000);
            } else {
                showBanner('⚔️ HIT!', `${myLives} ${myLives === 1 ? 'life' : 'lives'} remaining!`, 1200);
            }
            return;
        }

        if (action_data.type === 'ko_announce') {
            playSound('win');
            showBanner(`🏆 ${action_data.winner} SCORED A KO!`, `Eliminated ${action_data.loser}!`, 3000);
            return;
        }

        if (action_data.type === 'move') {
            if (!remotePlayers[sid]) {
                remotePlayers[sid] = createAvatar(0xe74c3c);
                scene.add(remotePlayers[sid]);
            }
            const rp = remotePlayers[sid];
            rp.position.set(action_data.x, 0, action_data.z);
            rp.rotation.y = action_data.rotY;
            rp.userData.sword.rotation.x = action_data.swinging ? -Math.PI / 2.3 : 0;
        }
    });

    function animateSwordFight() {
        requestAnimationFrame(animateSwordFight);

        if (invulnTimer > 0) {
            invulnTimer--;
            myPlayer.visible = (invulnTimer % 6 < 3); // Blink while invulnerable
        } else {
            myPlayer.visible = true;
        }

        if (myLives > 0) {
            const moveSpeed = 0.2;
            if (keys['w']) { myPlayer.position.z -= moveSpeed; myPlayer.rotation.y = 0; }
            if (keys['s']) { myPlayer.position.z += moveSpeed; myPlayer.rotation.y = Math.PI; }
            if (keys['a']) { myPlayer.position.x -= moveSpeed; myPlayer.rotation.y = Math.PI / 2; }
            if (keys['d']) { myPlayer.position.x += moveSpeed; myPlayer.rotation.y = -Math.PI / 2; }

            myPlayer.position.x = Math.max(-14, Math.min(14, myPlayer.position.x));
            myPlayer.position.z = Math.max(-14, Math.min(14, myPlayer.position.z));

            // Swing Sword & Check Hit Range
            if (keys[' '] && swingTimer <= 0) {
                swingTimer = 16;
                playSound('swing');

                // Check distance to other players
                for (const [targetSid, rp] of Object.entries(remotePlayers)) {
                    const dx = rp.position.x - myPlayer.position.x;
                    const dz = rp.position.z - myPlayer.position.z;
                    const dist = Math.hypot(dx, dz);

                    if (dist < 3.6) {
                        playSound('hit');
                        const kbX = (dx / (dist || 1)) * 3.5;
                        const kbZ = (dz / (dist || 1)) * 3.5;
                        socket.emit('player_action', {
                            server_id: SERVER_ID,
                            action_data: {
                                type: 'hit_player',
                                target_sid: targetSid,
                                attacker: USERNAME,
                                kbX,
                                kbZ
                            }
                        });
                    }
                }
            }
        }

        if (swingTimer > 0) {
            myPlayer.userData.sword.rotation.x = -Math.PI / 2.3;
            swingTimer--;
        } else {
            myPlayer.userData.sword.rotation.x = 0;
        }

        camera.position.set(myPlayer.position.x, 12, myPlayer.position.z + 15);
        camera.lookAt(myPlayer.position.x, 1.5, myPlayer.position.z);

        socket.emit('player_action', {
            server_id: SERVER_ID,
            action_data: {
                type: 'move',
                x: myPlayer.position.x,
                z: myPlayer.position.z,
                rotY: myPlayer.rotation.y,
                swinging: swingTimer > 0
            }
        });

        renderer.render(scene, camera);
    }
    animateSwordFight();
}