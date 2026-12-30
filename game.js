// Main game loop, mobile touch controls, camera, combat AI, 2-phase boss & localStorage save

import { SoundEngine } from './audio.js';
import { buildWorld, resolveCircleCollisions } from './world.js';
import { createPlayerMesh, spawnEnemies } from './entities.js';
import { ITEMS, INITIAL_QUESTS, getActiveQuestTarget } from './quests.js';
import { UIManager } from './ui.js';

const SAVE_KEY = 'valombre_save_v1';

export class Game {
  constructor() {
    this.audio = new SoundEngine();
    this.ui = new UIManager(this);
    this.quality = 'med';
    this.paused = true;
    this.started = false;
    this.bossEngaged = false;
    this.bossDefeated = false;

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.world = null;
    this.playerMesh = null;
    this.enemies = [];
    this.projectiles = [];
    this.hazards = [];
    this.shockwaves = [];

    this.camYaw = 0; // 0 looks toward -Z (into dungeon!)
    this.camPitch = 0.56;
    this.camDist = 9.2;
    this.shake = 0;

    this.player = { x: 0, z: 24, yaw: Math.PI, radius: 0.52 };
    this.state = this.defaultState();
    this.quests = INITIAL_QUESTS();

    // Input state
    this.moveInput = { x: 0, y: 0 };
    this.keys = {};
    this.joyActive = false;
    this.joyId = null;
    this.joyCenter = { x: 0, y: 0 };
    this.camDragId = null;
    this.camLastX = 0;

    // Combat timers
    this.attackTimer = 0;
    this.attackCooldown = 0;
    this.comboStep = 0;
    this.comboReset = 0;
    this.dodgeTimer = 0;
    this.dodgeDir = { x: 0, z: 0 };
    this.invulnTimer = 0;
    this.specialFxTimer = 0;
    this.walkPhase = 0;
    this.stepAccum = 0;
    this.time = 0;
    this.lastFrame = 0;
    this.rafId = null;
    this.currentInteract = null;

    this.initRenderer();
    this.initControls();
    this.registerServiceWorker();
    this.checkExistingSave();

    // Start subtle idle camera loop on title screen
    this.buildScene();
    this.lastFrame = performance.now();
    this.loop(this.lastFrame);
  }

  defaultState() {
    return {
      level: 1,
      xp: 0,
      nextXp: 80,
      hp: 120,
      maxHp: 120,
      sta: 100,
      maxSta: 100,
      baseAtk: 14,
      baseDef: 4,
      gold: 35,
      potions: 3,
      statPoints: 0,
      weapon: 'w_starter',
      armor: 'a_starter',
      ownedItems: ['w_starter', 'a_starter'],
      specialCd: 0,
      openedChests: [],
      pulledLevers: [],
      collectedRelics: [],
      altarUsed: false,
      bossDefeated: false,
    };
  }

  getTotalAtk() { return this.state.baseAtk + (ITEMS[this.state.weapon]?.atk || 0); }
  getTotalDef() { return this.state.baseDef + (ITEMS[this.state.armor]?.def || 0); }

  initRenderer() {
    const canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality !== 'low', powerPreference: 'high-performance' });
    this.applyQualityToRenderer();
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    window.addEventListener('resize', () => {
      if (!this.camera || !this.renderer) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  applyQualityToRenderer() {
    const dprCap = this.quality === 'high' ? 2 : this.quality === 'med' ? 1.5 : 1.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.shadowMap.enabled = this.quality === 'high';
    if (this.quality === 'high') this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  setQuality(q) {
    this.quality = q;
    this.applyQualityToRenderer();
    this.ui.toast(`Qualité : ${q === 'high' ? 'Haute' : q === 'med' ? 'Moyenne' : 'Basse'}`);
  }

  buildScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c141c);
    this.scene.fog = new THREE.FogExp2(0x0c141c, 0.022);

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 160);

    // Atmospheric lighting
    const hemi = new THREE.HemisphereLight(0x6fb8c9, 0x1a2621, 0.72);
    this.scene.add(hemi);
    const moon = new THREE.DirectionalLight(0xaadfff, 0.95);
    moon.position.set(18, 32, 24);
    if (this.quality === 'high') {
      moon.castShadow = true;
      moon.shadow.mapSize.width = 1024;
      moon.shadow.mapSize.height = 1024;
    }
    this.scene.add(moon);

    this.world = buildWorld(this.scene, this.quality);
    this.playerMesh = createPlayerMesh(this.scene);
    this.playerMesh.group.position.set(this.player.x, 0, this.player.z);

    // Soft personal hero lantern light so hero is always legible in dungeon
    this.heroLight = new THREE.PointLight(0x88f5ee, 1.15, 11, 1.6);
    this.heroLight.position.set(0, 2.4, 0);
    this.playerMesh.group.add(this.heroLight);

    this.enemies = spawnEnemies(this.scene);
    this.projectiles = [];
    this.hazards = [];
    this.shockwaves = [];
  }

  clearScene() {
    if (!this.scene) return;
    this.scene.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
    if (this.world?.disposeList) this.world.disposeList.forEach(d => d.dispose());
  }

  checkExistingSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      const btn = document.getElementById('btn-continue');
      if (btn) btn.classList.toggle('hidden', !raw);
    } catch (_) {}
  }

  saveGame() {
    try {
      const payload = {
        state: this.state,
        quests: this.quests,
        player: { x: this.player.x, z: this.player.z },
        bossDefeated: this.bossDefeated,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      this.checkExistingSave();
    } catch (_) {}
  }

  loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data.state) return false;
      this.state = { ...this.defaultState(), ...data.state };
      this.quests = data.quests || INITIAL_QUESTS();
      this.bossDefeated = !!data.bossDefeated;
      this.player.x = data.player?.x ?? 0;
      this.player.z = data.player?.z ?? 24;
      this.player.yaw = Math.PI;
      this.syncWorldFromState();
      return true;
    } catch (_) {
      return false;
    }
  }

  syncWorldFromState() {
    // Restore chests
    for (const c of this.world.chests) {
      if (this.state.openedChests.includes(c.id)) {
        c.opened = true;
        c.lid.rotation.x = -1.35;
        if (c.glow) c.glow.visible = false;
      }
    }
    // Restore levers & gates
    for (const l of this.world.levers) {
      if (this.state.pulledLevers.includes(l.id)) {
        l.pulled = true;
        l.orb.material.color.setHex(0x2ee6d6);
        l.orb.material.emissive.setHex(0x16a39a);
      }
    }
    const pulledA = this.world.levers.find(l => l.id === 'lever_a')?.pulled;
    const pulledB = this.world.levers.find(l => l.id === 'lever_b')?.pulled;
    const pulledC = this.world.levers.find(l => l.id === 'lever_c')?.pulled;
    if (pulledA && pulledB) this.world.setGateOpen('rune_gate', true);
    if (pulledC) this.world.setGateOpen('secret_gate', true);

    // Restore relics
    for (const r of this.world.relics) {
      if (this.state.collectedRelics.includes(r.id)) {
        r.collected = true;
        r.mesh.visible = false;
      }
    }
    // Restore altar
    if (this.state.altarUsed && this.world.altar) {
      this.world.altar.used = true;
      this.world.altar.crystal.material.color.setHex(0x2ee6d6);
    }
    // Restore boss state
    if (this.bossDefeated) {
      const boss = this.enemies.find(e => e.type === 'boss');
      if (boss) { boss.alive = false; boss.mesh.visible = false; }
      this.world.setGateOpen('boss_gate', true);
    }
    this.playerMesh.group.position.set(this.player.x, 0, this.player.z);
  }

  startNewGame() {
    this.audio.unlock();
    this.audio.click();
    this.clearScene();
    this.state = this.defaultState();
    this.quests = INITIAL_QUESTS();
    this.player = { x: 0, z: 24, yaw: Math.PI, radius: 0.52 };
    this.bossEngaged = false;
    this.bossDefeated = false;
    this.camYaw = 0;
    this.buildScene();
    this.ui.hideOverlay('title-screen');
    this.ui.showOverlay('hud');
    this.started = true;
    this.paused = false;
    this.saveGame();
    this.ui.toast('Parlez à Sage Élaria ou entrez dans le donjon !', 3200);
  }

  continueGame() {
    this.audio.unlock();
    this.audio.click();
    this.clearScene();
    this.buildScene();
    this.loadGame();
    this.ui.hideOverlay('title-screen');
    this.ui.showOverlay('hud');
    this.started = true;
    this.paused = false;
    this.ui.toast('Partie restaurée !');
  }

  continueOrRestart() {
    this.state.hp = this.state.maxHp;
    this.state.sta = this.state.maxSta;
    this.player.x = 0;
    this.player.z = 22;
    this.player.yaw = Math.PI;
    this.bossEngaged = false;
    this.world.setGateOpen('boss_gate', true);
    // Reset boss HP if still alive
    const boss = this.enemies.find(e => e.type === 'boss');
    if (boss && !this.bossDefeated) {
      boss.hp = boss.maxHp;
      boss.phase = 1;
      boss.mesh.position.set(0, 0, -82);
    }
    this.paused = false;
    this.ui.toast('Vous vous réveillez au village.');
  }

  recenterCamera() {
    this.camYaw = this.player.yaw + Math.PI;
    this.audio.click();
  }

  initControls() {
    // Virtual Joystick (left half)
    const joyZone = document.getElementById('joy-zone');
    const joyBase = document.getElementById('joy-base');
    const joyKnob = document.getElementById('joy-knob');

    const updateJoy = (cx, cy) => {
      const dx = cx - this.joyCenter.x;
      const dy = cy - this.joyCenter.y;
      const maxR = 46;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;
      joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
      this.moveInput.x = kx / maxR;
      this.moveInput.y = ky / maxR;
    };

    joyZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.audio.unlock();
      if (this.joyActive) return;
      const t = e.changedTouches[0];
      this.joyActive = true;
      this.joyId = t.identifier;
      const rect = joyBase.getBoundingClientRect();
      this.joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      updateJoy(t.clientX, t.clientY);
    }, { passive: false });

    joyZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyId) updateJoy(t.clientX, t.clientY);
      }
    }, { passive: false });

    const endJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyId) {
          this.joyActive = false;
          this.joyId = null;
          joyKnob.style.transform = 'translate(0px, 0px)';
          this.moveInput.x = 0;
          this.moveInput.y = 0;
        }
      }
    };
    joyZone.addEventListener('touchend', endJoy);
    joyZone.addEventListener('touchcancel', endJoy);

    // Camera drag on right half of canvas
    const canvas = document.getElementById('game-canvas');
    canvas.addEventListener('touchstart', (e) => {
      this.audio.unlock();
      for (const t of e.changedTouches) {
        if (t.clientX > window.innerWidth * 0.42 && this.camDragId === null) {
          this.camDragId = t.identifier;
          this.camLastX = t.clientX;
        }
      }
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.camDragId) {
          const dx = t.clientX - this.camLastX;
          this.camLastX = t.clientX;
          this.camYaw -= dx * 0.0068;
        }
      }
    }, { passive: true });
    const endCam = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.camDragId) this.camDragId = null;
      }
    };
    canvas.addEventListener('touchend', endCam);
    canvas.addEventListener('touchcancel', endCam);

    // Mouse drag camera on desktop
    let mouseDown = false, lastMX = 0;
    canvas.addEventListener('mousedown', (e) => { mouseDown = true; lastMX = e.clientX; this.audio.unlock(); });
    window.addEventListener('mouseup', () => mouseDown = false);
    window.addEventListener('mousemove', (e) => {
      if (!mouseDown || this.paused) return;
      this.camYaw -= (e.clientX - lastMX) * 0.0055;
      lastMX = e.clientX;
    });

    // Touch action buttons
    const bindBtn = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); this.audio.unlock(); fn(); }, { passive: false });
      el.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); this.audio.unlock(); fn(); });
    };
    bindBtn('btn-attack', () => this.doAttack());
    bindBtn('btn-dodge', () => this.doDodge());
    bindBtn('btn-special', () => this.doSpecial());
    bindBtn('btn-potion', () => this.usePotion());
    bindBtn('btn-interact', () => this.doInteract());

    // Keyboard fallback
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (this.paused) return;
      if (k === ' ' || k === 'j') { e.preventDefault(); this.doAttack(); }
      if (k === 'shift' || k === 'k') this.doDodge();
      if (k === 'f' || k === 'q') this.doSpecial();
      if (k === 'e') this.doInteract();
      if (k === 'r' || k === 'h') this.usePotion();
      if (k === 'i' || k === 'tab') { e.preventDefault(); this.ui.openMenu('inv'); }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });
  }

  doAttack() {
    if (this.paused || this.attackCooldown > 0 || this.dodgeTimer > 0) return;
    this.attackTimer = 0.24;
    this.attackCooldown = 0.30;
    this.comboStep = this.comboReset > 0 ? (this.comboStep + 1) % 3 : 0;
    this.comboReset = 0.9;
    this.audio.swordSwing(this.comboStep);

    const dmgMult = this.comboStep === 2 ? 1.45 : this.comboStep === 1 ? 1.15 : 1.0;
    const baseDmg = this.getTotalAtk() * dmgMult;
    const reach = 3.25;
    let hitAny = false;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.mesh.position.x - this.player.x;
      const dz = e.mesh.position.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= reach + e.radius) {
        const angTo = Math.atan2(dx, dz);
        const diff = Math.abs(Math.atan2(Math.sin(angTo - this.player.yaw), Math.cos(angTo - this.player.yaw)));
        if (diff < 1.35 || dist < 1.6) {
          this.damageEnemy(e, Math.round(baseDmg), this.comboStep === 2);
          hitAny = true;
        }
      }
    }
    if (hitAny) this.shake = this.comboStep === 2 ? 0.24 : 0.12;
  }

  doDodge() {
    if (this.paused || this.dodgeTimer > 0 || this.state.sta < 22) return;
    this.state.sta -= 22;
    this.dodgeTimer = 0.26;
    this.invulnTimer = 0.36;
    this.audio.dodge();
    const { x, z } = this.getMoveVector();
    if (Math.hypot(x, z) > 0.1) {
      this.dodgeDir = { x, z };
    } else {
      this.dodgeDir = { x: Math.sin(this.player.yaw), z: Math.cos(this.player.yaw) };
    }
  }

  doSpecial() {
    if (this.paused || this.state.specialCd > 0 || this.state.sta < 28) return;
    this.state.sta -= 28;
    this.state.specialCd = 5.5;
    this.specialFxTimer = 0.42;
    this.audio.special();
    this.shake = 0.28;

    const dmg = Math.round(this.getTotalAtk() * 2.1);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dist = Math.hypot(e.mesh.position.x - this.player.x, e.mesh.position.z - this.player.z);
      if (dist <= 4.3 + e.radius) {
        this.damageEnemy(e, dmg, true);
      }
    }
  }

  usePotion() {
    if (this.state.potions <= 0 || this.state.hp >= this.state.maxHp) return;
    this.state.potions--;
    const heal = Math.round(this.state.maxHp * 0.6);
    this.state.hp = Math.min(this.state.maxHp, this.state.hp + heal);
    this.audio.potion();
    this.ui.spawnDamageNumber(new THREE.Vector3(this.player.x, 2.2, this.player.z), `+${heal}`, '#4fff9b', this.camera);
    this.ui.toast(`+${heal} PV`);
  }

  damageEnemy(e, amount, heavy = false) {
    e.hp -= amount;
    e.flashTimer = 0.14;
    this.audio.hit(heavy);
    this.ui.spawnDamageNumber(new THREE.Vector3(e.mesh.position.x, e.type === 'boss' ? 4.4 : 2.2, e.mesh.position.z), `${amount}`, heavy ? '#ffd166' : '#ffffff', this.camera);

    // Knockback
    if (e.type !== 'boss') {
      const dx = e.mesh.position.x - this.player.x;
      const dz = e.mesh.position.z - this.player.z;
      const d = Math.hypot(dx, dz) || 1;
      e.vx += (dx / d) * (heavy ? 7.5 : 4.2);
      e.vz += (dz / d) * (heavy ? 7.5 : 4.2);
    }

    // Boss Phase 2 transition at 50% HP
    if (e.type === 'boss' && e.phase === 1 && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      e.phase = 2;
      e.speed = 4.4;
      e.windupDur = 0.62;
      e.matGlow.color.setHex(0xc83bff);
      e.matGlow.emissive.setHex(0x9b2bff);
      this.audio.bossPhase2();
      this.shake = 0.45;
      this.ui.toast("PHASE II — Malakor libère la fureur des braises !", 3200);
    }

    if (e.hp <= 0) {
      e.alive = false;
      e.mesh.visible = false;
      this.gainXP(e.xp);
      this.state.gold += e.gold;
      this.ui.toast(`+${e.xp} XP · +${e.gold} Or`);

      if (e.type !== 'boss') {
        const q = this.quests.hunt_shadows;
        if (q && q.status === 'active') {
          q.progress = Math.min(q.goal, q.progress + 1);
          if (q.progress >= q.goal) {
            q.status = 'ready';
            this.ui.toast('Quête "Chasse aux Ombres" prête à valider chez Mara !', 3400);
          }
        }
      } else {
        this.onBossDefeated();
      }
      this.saveGame();
    }
  }

  onBossDefeated() {
    this.bossDefeated = true;
    this.state.bossDefeated = true;
    this.bossEngaged = false;
    this.world.setGateOpen('boss_gate', true);
    this.quests.main_boss.progress = 1;
    this.quests.main_boss.status = 'done';
    if (!this.state.ownedItems.includes('w_ember')) {
      this.state.ownedItems.push('w_ember');
      this.equipItem('w_ember');
    }
    this.audio.levelUp();
    this.saveGame();
    setTimeout(() => {
      this.paused = true;
      this.ui.showOverlay('victory-screen');
    }, 800);
  }

  damagePlayer(raw) {
    if (this.invulnTimer > 0 || this.paused) return;
    const dmg = Math.max(2, Math.round(raw - this.getTotalDef() * 0.55));
    this.state.hp = Math.max(0, this.state.hp - dmg);
    this.invulnTimer = 0.45;
    this.shake = 0.25;
    this.audio.playerHurt();
    this.ui.spawnDamageNumber(new THREE.Vector3(this.player.x, 2.2, this.player.z), `-${dmg}`, '#ff5a5a', this.camera);

    if (this.state.hp <= 0) {
      this.paused = true;
      this.ui.showOverlay('gameover-screen');
    }
  }

  gainXP(amount) {
    this.state.xp += amount;
    while (this.state.xp >= this.state.nextXp) {
      this.state.xp -= this.state.nextXp;
      this.state.level++;
      this.state.nextXp = Math.round(this.state.nextXp * 1.45);
      this.state.maxHp += 15;
      this.state.hp = this.state.maxHp;
      this.state.sta = this.state.maxSta;
      this.state.baseAtk += 2;
      this.state.statPoints += 2;
      this.audio.levelUp();
      this.ui.toast(`Niveau ${this.state.level} ! (+2 points de stat)`, 3000);
    }
  }

  spendStatPoint(stat) {
    if (this.state.statPoints <= 0) return;
    this.state.statPoints--;
    if (stat === 'hp') { this.state.maxHp += 20; this.state.hp += 20; }
    if (stat === 'atk') this.state.baseAtk += 3;
    if (stat === 'def') this.state.baseDef += 2;
    if (stat === 'sta') { this.state.maxSta += 15; this.state.sta += 15; }
    this.saveGame();
  }

  equipItem(id) {
    const it = ITEMS[id];
    if (!it) return;
    if (it.type === 'weapon') {
      this.state.weapon = id;
      const color = it.legendary ? 0xff9638 : id === 'w_runic' ? 0x9b6bff : 0x2ee6d6;
      this.playerMesh.blade.material.color.setHex(color);
      this.playerMesh.blade.material.emissive.setHex(color);
    } else {
      this.state.armor = id;
    }
    this.saveGame();
  }

  findNearestInteractable() {
    const px = this.player.x, pz = this.player.z;
    let best = null, bestD = 99;

    for (const n of this.world.npcs) {
      const d = Math.hypot(n.x - px, n.z - pz);
      if (d < n.interactRadius && d < bestD) { best = { kind: 'npc', obj: n, shortLabel: 'Parler' }; bestD = d; }
    }
    for (const c of this.world.chests) {
      if (c.opened) continue;
      const d = Math.hypot(c.x - px, c.z - pz);
      if (d < c.interactRadius && d < bestD) { best = { kind: 'chest', obj: c, shortLabel: 'Coffre' }; bestD = d; }
    }
    for (const l of this.world.levers) {
      if (l.pulled) continue;
      const d = Math.hypot(l.x - px, l.z - pz);
      if (d < l.interactRadius && d < bestD) { best = { kind: 'lever', obj: l, shortLabel: 'Levier' }; bestD = d; }
    }
    for (const r of this.world.relics) {
      if (r.collected) continue;
      const d = Math.hypot(r.x - px, r.z - pz);
      if (d < r.interactRadius && d < bestD) { best = { kind: 'relic', obj: r, shortLabel: 'Relique' }; bestD = d; }
    }
    if (this.world.altar && !this.world.altar.used) {
      const d = Math.hypot(this.world.altar.x - px, this.world.altar.z - pz);
      if (d < this.world.altar.interactRadius && d < bestD) { best = { kind: 'altar', obj: this.world.altar, shortLabel: 'Autel' }; bestD = d; }
    }
    return best;
  }

  doInteract() {
    if (this.paused) return;
    const t = this.currentInteract;
    if (!t) return;

    if (t.kind === 'chest') {
      const c = t.obj;
      c.opened = true;
      if (c.glow) c.glow.visible = false;
      if (!this.state.openedChests.includes(c.id)) this.state.openedChests.push(c.id);
      this.audio.chest();
      const parts = [];
      if (c.reward.gold) { this.state.gold += c.reward.gold; parts.push(`+${c.reward.gold} Or`); }
      if (c.reward.potions) { this.state.potions += c.reward.potions; parts.push(`+${c.reward.potions} Potion(s)`); }
      if (c.reward.item && !this.state.ownedItems.includes(c.reward.item)) {
        this.state.ownedItems.push(c.reward.item);
        this.equipItem(c.reward.item);
        parts.push(`${ITEMS[c.reward.item].name} !`);
      }
      this.ui.toast(`Coffre ouvert : ${parts.join(', ')}`, 3200);
      this.saveGame();
    } else if (t.kind === 'lever') {
      const l = t.obj;
      l.pulled = true;
      l.orb.material.color.setHex(0x2ee6d6);
      l.orb.material.emissive.setHex(0x16a39a);
      if (!this.state.pulledLevers.includes(l.id)) this.state.pulledLevers.push(l.id);
      this.audio.lever();
      const pA = this.world.levers.find(x => x.id === 'lever_a').pulled;
      const pB = this.world.levers.find(x => x.id === 'lever_b').pulled;
      if (l.id === 'lever_c') {
        this.world.setGateOpen('secret_gate', true);
        this.ui.toast('Un passage secret s’ouvre à l’est !', 3200);
      } else if (pA && pB) {
        this.world.setGateOpen('rune_gate', true);
        this.ui.toast('La grande porte runique est déverrouillée !', 3200);
      } else {
        this.ui.toast(`${l.label} activé !`);
      }
      this.saveGame();
    } else if (t.kind === 'relic') {
      const r = t.obj;
      r.collected = true;
      r.mesh.visible = false;
      if (!this.state.collectedRelics.includes(r.id)) this.state.collectedRelics.push(r.id);
      this.audio.chest();
      const q = this.quests.collect_relics;
      if (q) {
        if (q.status === 'available') q.status = 'active';
        q.progress = Math.min(q.goal, this.state.collectedRelics.length);
        if (q.progress >= q.goal) {
          q.status = 'ready';
          this.ui.toast("Toutes les reliques trouvées ! Retournez voir Sage Élaria.", 3400);
        } else {
          this.ui.toast(`Relique d'Éther (${q.progress}/${q.goal})`);
        }
      }
      this.saveGame();
    } else if (t.kind === 'altar') {
      this.ui.openDialogue(
        "Autel de l'Aube",
        'Sanctuaire Ancien',
        "Une énergie double pulse dans le cristal. Quelle voie choisissez-vous ?",
        [
          {
            label: 'Purifier (+35 PV max & 100 Or)',
            primary: true,
            onClick: () => {
              this.world.altar.used = true;
              this.world.altar.crystal.material.color.setHex(0x2ee6d6);
              this.state.altarUsed = true;
              this.state.maxHp += 35;
              this.state.hp = this.state.maxHp;
              this.state.gold += 100;
              this.quests.altar_choice.choice = 'purify';
              this.quests.altar_choice.progress = 1;
              this.quests.altar_choice.status = 'ready';
              this.audio.levelUp();
              this.saveGame();
              this.ui.closeDialogue();
              this.ui.toast('Autel purifié ! Retournez voir Mara.');
            },
          },
          {
            label: 'Absorber (+10 ATK & +6 END)',
            gold: true,
            onClick: () => {
              this.world.altar.used = true;
              this.world.altar.crystal.material.color.setHex(0x9b6bff);
              this.state.altarUsed = true;
              this.state.baseAtk += 10;
              this.state.maxSta += 6;
              this.state.sta = this.state.maxSta;
              this.quests.altar_choice.choice = 'absorb';
              this.quests.altar_choice.progress = 1;
              this.quests.altar_choice.status = 'ready';
              this.audio.bossPhase2();
              this.saveGame();
              this.ui.closeDialogue();
              this.ui.toast('Pouvoir absorbé ! Retournez voir Mara.');
            },
          },
          { label: 'Plus tard', onClick: () => this.ui.closeDialogue() },
        ]
      );
    } else if (t.kind === 'npc') {
      this.talkToNPC(t.obj);
    }
  }

  talkToNPC(npc) {
    this.audio.npc();
    if (npc.id === 'blacksmith') {
      this.ui.openShop();
    } else if (npc.id === 'sage') {
      const q = this.quests.collect_relics;
      if (q.status === 'ready') {
        q.status = 'done';
        this.gainXP(130);
        this.state.gold += 90;
        if (!this.state.ownedItems.includes('a_moss')) {
          this.state.ownedItems.push('a_moss');
          this.equipItem('a_moss');
        }
        this.audio.levelUp();
        this.saveGame();
        this.ui.openDialogue('Sage Élaria', 'Gardienne du Sanctuaire', "Ces reliques brillent d'une lumière oubliée ! Prenez cette Armure de Mousse Runique, 90 Or et ma bénédiction.", [
          { label: 'Merci !', primary: true, onClick: () => this.ui.closeDialogue() },
        ]);
      } else if (q.status === 'available') {
        this.ui.openDialogue(
          'Sage Élaria',
          'Gardienne du Sanctuaire',
          "Malakor retient Valombre dans l'ombre. Activez les deux leviers de la salle centrale pour briser la porte runique. Si vous retrouvez aussi les 3 reliques d'éther cachées, je vous offrirai une armure ancienne.",
          [
            {
              label: 'Accepter la quête des reliques',
              primary: true,
              onClick: () => {
                q.status = 'active';
                this.saveGame();
                this.ui.closeDialogue();
                this.ui.toast('Quête acceptée : Les 3 Reliques d’Éther');
              },
            },
            { label: 'À bientôt', onClick: () => this.ui.closeDialogue() },
          ]
        );
      } else {
        this.ui.openDialogue('Sage Élaria', 'Gardienne du Sanctuaire',
          this.bossDefeated
            ? "La lumière d'éther est revenue sur Valombre. Merci, héros !"
            : "Avancez vers le nord. Deux leviers ouvrent la porte runique ; un troisième cache une salle au trésor.",
          [{ label: 'Compris', primary: true, onClick: () => this.ui.closeDialogue() }]
        );
      }
    } else if (npc.id === 'villager') {
      const q1 = this.quests.hunt_shadows;
      const q2 = this.quests.altar_choice;
      if (q1.status === 'ready') {
        q1.status = 'done';
        this.gainXP(90);
        this.state.gold += 60;
        this.state.potions += 2;
        this.audio.levelUp();
        this.saveGame();
        this.ui.openDialogue('Mara la Cueilleuse', 'Villageoise', "Vous avez repoussé ces ombres ! Voici 60 Or et 2 potions de soin pour votre route.", [
          { label: 'Merci !', primary: true, onClick: () => this.ui.closeDialogue() },
        ]);
      } else if (q2.status === 'ready') {
        q2.status = 'done';
        this.gainXP(80);
        this.audio.levelUp();
        this.saveGame();
        this.ui.openDialogue('Mara la Cueilleuse', 'Villageoise',
          q2.choice === 'purify'
            ? "L'air semble déjà plus pur depuis le village... Vous avez fait le bon choix."
            : "Une aura sombre émane de vous... J'espère que vous saurez maîtriser cette puissance.",
          [{ label: 'Continuer', primary: true, onClick: () => this.ui.closeDialogue() }]
        );
      } else {
        const actions = [];
        if (q1.status === 'available') {
          actions.push({
            label: 'Chasse aux Ombres (3 ennemis)',
            primary: true,
            onClick: () => { q1.status = 'active'; this.saveGame(); this.ui.closeDialogue(); this.ui.toast('Quête acceptée : Chasse aux Ombres'); },
          });
        }
        if (q2.status === 'available') {
          actions.push({
            label: "L'Autel de l'Aube (Choix)",
            gold: true,
            onClick: () => { q2.status = 'active'; this.saveGame(); this.ui.closeDialogue(); this.ui.toast("Quête acceptée : L'Autel de l'Aube"); },
          });
        }
        actions.push({ label: 'Fermer', onClick: () => this.ui.closeDialogue() });
        this.ui.openDialogue('Mara la Cueilleuse', 'Villageoise', "Les créatures du donjon s'agitent et l'ancien autel attend une main brave. Voulez-vous m'aider ?", actions);
      }
    }
  }

  getMoveVector() {
    let ix = this.moveInput.x;
    let iy = this.moveInput.y;
    if (this.keys['w'] || this.keys['arrowup']) iy -= 1;
    if (this.keys['s'] || this.keys['arrowdown']) iy += 1;
    if (this.keys['a'] || this.keys['arrowleft']) ix -= 1;
    if (this.keys['d'] || this.keys['arrowright']) ix += 1;
    const len = Math.hypot(ix, iy);
    if (len > 1) { ix /= len; iy /= len; }
    // Convert relative to camera yaw
    const sinY = Math.sin(this.camYaw), cosY = Math.cos(this.camYaw);
    return { x: ix * cosY + iy * sinY, z: -ix * sinY + iy * cosY };
  }

  spawnProjectile(x, z, vx, vz, dmg, color = 0x38d8ff, life = 3.2) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 8),
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.position.set(x, 1.3, z);
    this.scene.add(mesh);
    this.projectiles.push({ mesh, x, z, vx, vz, dmg, life });
  }

  spawnHazard(x, z, radius, dmg, delay = 1.05) {
    const ring = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 24),
      new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.08, z);
    this.scene.add(ring);
    this.hazards.push({ mesh: ring, x, z, radius, dmg, timer: delay, maxDelay: delay });
  }

  spawnShockwave(x, z, dmg) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.35, 32),
      new THREE.MeshBasicMaterial({ color: 0xff7b38, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.14, z);
    this.scene.add(ring);
    this.shockwaves.push({ mesh: ring, x, z, r: 1.0, maxR: 11.5, speed: 9.5, dmg, hitPlayer: false });
  }

  updateEnemies(dt) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const pos = e.mesh.position;

      // Hit flash
      if (e.flashTimer > 0) {
        e.flashTimer -= dt;
        e.matBody.emissive.setHex(e.flashTimer > 0 ? 0xffffff : 0x000000);
        e.matBody.emissiveIntensity = e.flashTimer > 0 ? 0.65 : 0;
      }

      // Knockback decay
      if (Math.abs(e.vx) > 0.05 || Math.abs(e.vz) > 0.05) {
        const res = resolveCircleCollisions(pos.x + e.vx * dt, pos.z + e.vz * dt, e.radius, this.world.colliders);
        pos.x = res.x; pos.z = res.z;
        e.vx *= Math.pow(0.05, dt);
        e.vz *= Math.pow(0.05, dt);
      }

      const dx = this.player.x - pos.x;
      const dz = this.player.z - pos.z;
      const dist = Math.hypot(dx, dz);

      const aggroRange = e.type === 'boss' ? 18 : 11.5;
      const attackRange = e.type === 'ranged' ? 8.5 : e.type === 'boss' ? 4.3 : e.type === 'elite' ? 2.6 : 2.15;

      // Boss activation when player enters sealed arena
      if (e.type === 'boss' && !this.bossEngaged && !this.bossDefeated && this.player.z < -69.5) {
        this.bossEngaged = true;
        this.world.setGateOpen('boss_gate', false);
        this.audio.bossAlert();
        this.ui.toast("Malakor scelle l'arène !", 3000);
      }

      if (e.attackCooldown > 0) e.attackCooldown -= dt;

      if (e.state === 'windup') {
        e.timer -= dt;
        const pct = 1 - Math.max(0, e.timer / e.windupDur);
        e.telegraph.material.opacity = 0.25 + pct * 0.6;
        e.telegraph.scale.setScalar(0.75 + pct * 0.45);
        e.wPivot.rotation.x = -pct * 1.1;
        if (e.timer <= 0) {
          e.telegraph.material.opacity = 0;
          e.wPivot.rotation.x = 0.7;
          if (e.type === 'boss') {
            this.executeBossAttack(e, dx, dz, dist);
          } else if (e.type === 'ranged') {
            const d = dist || 1;
            this.spawnProjectile(pos.x, pos.z, (dx / d) * 10.5, (dz / d) * 10.5, e.atk, 0x38d8ff);
            e.attackCooldown = 1.85;
          } else {
            if (dist <= attackRange + 1.0) this.damagePlayer(e.atk);
            e.attackCooldown = 1.25;
          }
          e.state = 'recover';
          e.timer = 0.35;
        }
      } else if (e.state === 'recover') {
        e.timer -= dt;
        e.wPivot.rotation.x *= 0.85;
        if (e.timer <= 0) e.state = 'chase';
      } else if (dist < aggroRange && (e.type !== 'boss' || this.bossEngaged)) {
        e.mesh.rotation.y = Math.atan2(dx, dz);
        if (dist <= attackRange && e.attackCooldown <= 0) {
          e.state = 'windup';
          e.timer = e.windupDur;
        } else if (dist > (e.type === 'ranged' ? 5.2 : attackRange * 0.85)) {
          const mx = (dx / (dist || 1)) * e.speed * dt;
          const mz = (dz / (dist || 1)) * e.speed * dt;
          const res = resolveCircleCollisions(pos.x + mx, pos.z + mz, e.radius, this.world.colliders);
          pos.x = res.x; pos.z = res.z;
        }
      } else {
        // Gentle idle patrol around home
        e.timer -= dt;
        if (e.timer <= 0) {
          e.timer = 2 + Math.random() * 2;
          const ang = Math.random() * Math.PI * 2;
          e.vx = Math.cos(ang) * 0.8;
          e.vz = Math.sin(ang) * 0.8;
        }
        const hd = Math.hypot(pos.x - e.homeX, pos.z - e.homeZ);
        if (hd > 3.5) {
          pos.x += (e.homeX - pos.x) * dt * 0.8;
          pos.z += (e.homeZ - pos.z) * dt * 0.8;
        }
      }
    }
  }

  executeBossAttack(e, dx, dz, dist) {
    const pos = e.mesh.position;
    const act = e.bossActionIdx++;
    if (e.phase === 1) {
      if (act % 2 === 0) {
        // Heavy melee cleave
        if (dist <= 5.2) this.damagePlayer(e.atk + 4);
        this.shake = 0.28;
        e.attackCooldown = 1.4;
      } else {
        // Shockwave ring
        this.spawnShockwave(pos.x, pos.z, e.atk);
        e.attackCooldown = 1.8;
      }
    } else {
      // Phase 2: radial projectiles + ground danger zones + shockwave
      if (act % 3 === 0) {
        const baseAng = Math.atan2(dx, dz);
        [-0.38, 0, 0.38].forEach(off => {
          this.spawnProjectile(pos.x, pos.z, Math.sin(baseAng + off) * 11.5, Math.cos(baseAng + off) * 11.5, e.atk + 2, 0xc83bff, 3.0);
        });
        e.attackCooldown = 1.15;
      } else if (act % 3 === 1) {
        this.spawnHazard(this.player.x, this.player.z, 2.9, e.atk + 6, 1.0);
        this.spawnHazard(this.player.x + (Math.random() - 0.5) * 6, this.player.z + (Math.random() - 0.5) * 6, 2.5, e.atk + 4, 1.15);
        e.attackCooldown = 1.25;
      } else {
        this.spawnShockwave(pos.x, pos.z, e.atk + 4);
        if (dist <= 5.2) this.damagePlayer(e.atk + 6);
        e.attackCooldown = 1.35;
      }
    }
  }

  updateProjectilesAndHazards(dt) {
    // Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, 1.3, p.z);
      const d = Math.hypot(p.x - this.player.x, p.z - this.player.z);
      if (d < 0.85) {
        this.damagePlayer(p.dmg);
        p.life = 0;
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
    // Ground danger zones
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.timer -= dt;
      const pct = 1 - Math.max(0, h.timer / h.maxDelay);
      h.mesh.material.opacity = 0.2 + pct * 0.65;
      if (h.timer <= 0) {
        const d = Math.hypot(h.x - this.player.x, h.z - this.player.z);
        if (d <= h.radius) this.damagePlayer(h.dmg);
        this.shake = 0.2;
        this.scene.remove(h.mesh);
        this.hazards.splice(i, 1);
      }
    }
    // Expanding shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.r += sw.speed * dt;
      sw.mesh.scale.setScalar(sw.r);
      sw.mesh.material.opacity = Math.max(0, 1 - sw.r / sw.maxR);
      const d = Math.hypot(sw.x - this.player.x, sw.z - this.player.z);
      if (!sw.hitPlayer && Math.abs(d - sw.r) < 0.85) {
        sw.hitPlayer = true;
        this.damagePlayer(sw.dmg);
      }
      if (sw.r >= sw.maxR) {
        this.scene.remove(sw.mesh);
        this.shockwaves.splice(i, 1);
      }
    }
  }

  updatePlayer(dt) {
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.attackTimer > 0) this.attackTimer -= dt;
    if (this.comboReset > 0) this.comboReset -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.state.specialCd > 0) this.state.specialCd = Math.max(0, this.state.specialCd - dt);
    this.state.sta = Math.min(this.state.maxSta, this.state.sta + dt * 22);

    let speed = 6.2;
    let mx = 0, mz = 0;

    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      mx = this.dodgeDir.x * 13.5 * dt;
      mz = this.dodgeDir.z * 13.5 * dt;
      this.player.yaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    } else {
      const mv = this.getMoveVector();
      const mag = Math.hypot(mv.x, mv.z);
      if (mag > 0.08) {
        mx = mv.x * speed * dt;
        mz = mv.z * speed * dt;
        const targetYaw = Math.atan2(mv.x, mv.z);
        let diff = Math.atan2(Math.sin(targetYaw - this.player.yaw), Math.cos(targetYaw - this.player.yaw));
        this.player.yaw += diff * Math.min(1, dt * 12);
        this.walkPhase += dt * 11;
        this.stepAccum += dt;
        if (this.stepAccum > 0.36) {
          this.stepAccum = 0;
          this.audio.footstep(this.player.z < 4);
        }
      } else {
        this.walkPhase = 0;
      }
    }

    const res = resolveCircleCollisions(this.player.x + mx, this.player.z + mz, this.player.radius, this.world.colliders);
    this.player.x = res.x;
    this.player.z = res.z;

    const pm = this.playerMesh;
    pm.group.position.set(this.player.x, this.dodgeTimer > 0 ? 0.25 : 0, this.player.z);
    pm.group.rotation.y = this.player.yaw;

    // Walk legs
    const swing = Math.sin(this.walkPhase) * 0.45;
    pm.legL.rotation.x = swing;
    pm.legR.rotation.x = -swing;
    pm.cape.rotation.x = 0.18 + Math.abs(swing) * 0.3;

    // Sword swing animation
    if (this.attackTimer > 0) {
      const p = 1 - this.attackTimer / 0.24;
      const dir = this.comboStep === 1 ? -1 : 1;
      pm.weaponPivot.rotation.y = dir * (-1.3 + p * 2.6);
      pm.weaponPivot.rotation.x = 0.2;
    } else {
      pm.weaponPivot.rotation.y *= 0.8;
      pm.weaponPivot.rotation.x *= 0.8;
    }

    // Special AoE ring pulse
    if (this.specialFxTimer > 0) {
      this.specialFxTimer -= dt;
      const p = 1 - this.specialFxTimer / 0.42;
      pm.aoeRing.material.opacity = (1 - p) * 0.85;
      pm.aoeRing.scale.setScalar(0.5 + p * 0.85);
    } else {
      pm.aoeRing.material.opacity = 0;
    }

    this.currentInteract = this.findNearestInteractable();
  }

  updateCamera(dt) {
    if (!this.started) {
      const a = this.time * 0.16;
      this.camera.position.set(Math.sin(a) * 18, 9.5, 19 + Math.cos(a) * 18);
      this.camera.lookAt(0, 1.5, 14);
      return;
    }
    const dist = this.camDist;
    const height = 5.8;
    const targetX = this.player.x + Math.sin(this.camYaw) * dist;
    const targetZ = this.player.z + Math.cos(this.camYaw) * dist;
    const shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const shakeY = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.4);

    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, dt * 8) + shakeX;
    this.camera.position.y += (height - this.camera.position.y) * Math.min(1, dt * 8) + shakeY;
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, dt * 8);
    this.camera.lookAt(this.player.x, 1.4, this.player.z);
  }

  computeCompass() {
    const tgt = getActiveQuestTarget(this.quests, this.world.relics);
    const dx = tgt.x - this.player.x;
    const dz = tgt.z - this.player.z;
    const dist = Math.hypot(dx, dz);
    const worldAngle = Math.atan2(dx, -dz); // 0 = north (-Z)
    const rel = worldAngle + this.camYaw;
    return { angleDeg: (rel * 180) / Math.PI, dist, label: tgt.label };
  }

  loop(now) {
    this.rafId = requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.time += dt;

    if (this.world) this.world.update(dt, this.time);

    if (this.started && !this.paused) {
      this.updatePlayer(dt);
      this.updateEnemies(dt);
      this.updateProjectilesAndHazards(dt);
      const boss = this.enemies.find(e => e.type === 'boss');
      this.ui.updateHUD(this.state, this.quests, boss, this.currentInteract, this.computeCompass());
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__VALOMBRE__ = new Game();
});
