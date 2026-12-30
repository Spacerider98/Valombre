// Minimalist, responsive HUD, modals, floating damage numbers & quest compass

import { ITEMS, POTION_COST } from './quests.js';

export class UIManager {
  constructor(game) {
    this.game = game;
    this.toastTimer = null;
    this.dmgLayer = document.getElementById('dmg-layer');
    this.bindStaticButtons();
  }

  bindStaticButtons() {
    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', (e) => { e.stopPropagation(); this.game.audio.unlock(); fn(); });
    };

    on('btn-new-game', () => this.game.startNewGame());
    on('btn-continue', () => this.game.continueGame());
    on('btn-mute', () => this.toggleMute());
    on('btn-menu', () => this.openMenu('inv'));
    on('btn-recenter', () => this.game.recenterCamera());
    on('btn-close-modal', () => this.closeModal());
    on('btn-close-dlg', () => this.closeDialogue());
    on('btn-vic-continue', () => { this.hideOverlay('victory-screen'); this.game.paused = false; });
    on('btn-vic-restart', () => { this.hideOverlay('victory-screen'); this.game.startNewGame(); });
    on('btn-go-retry', () => { this.hideOverlay('gameover-screen'); this.game.continueOrRestart(); });
    on('btn-go-new', () => { this.hideOverlay('gameover-screen'); this.game.startNewGame(); });

    // Menu tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.game.audio.click();
        this.openMenu(btn.dataset.tab);
      });
    });

    // Quality buttons
    document.querySelectorAll('.qual-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.game.audio.click();
        this.game.setQuality(btn.dataset.q);
        this.renderSettings();
      });
    });
  }

  toggleMute() {
    const m = this.game.audio.toggleMute();
    const btn = document.getElementById('btn-mute');
    if (btn) btn.textContent = m ? '🔇' : '🔊';
  }

  showOverlay(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
  }

  hideOverlay(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  }

  toast(msg, duration = 2600) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), duration);
  }

  updateHUD(state, quests, boss, interactTarget, compassInfo) {
    // Bars
    const setBar = (id, cur, max) => {
      const el = document.getElementById(id);
      if (el) el.style.width = `${Math.max(0, Math.min(100, (cur / Math.max(1, max)) * 100))}%`;
    };
    setBar('bar-hp', state.hp, state.maxHp);
    setBar('bar-sta', state.sta, state.maxSta);
    setBar('bar-xp', state.xp, state.nextXp);

    const txtHp = document.getElementById('txt-hp');
    if (txtHp) txtHp.textContent = `${Math.ceil(state.hp)}/${state.maxHp}`;
    const txtLvl = document.getElementById('txt-lvl');
    if (txtLvl) txtLvl.textContent = `Niv. ${state.level}`;
    const txtGold = document.getElementById('txt-gold');
    if (txtGold) txtGold.textContent = `${state.gold} Or`;
    const potCount = document.getElementById('pot-count');
    if (potCount) potCount.textContent = state.potions;

    // Special cooldown overlay
    const specBtn = document.getElementById('btn-special');
    if (specBtn) {
      if (state.specialCd > 0) {
        specBtn.classList.add('on-cd');
        specBtn.dataset.cd = state.specialCd.toFixed(1);
      } else {
        specBtn.classList.remove('on-cd');
        specBtn.dataset.cd = '';
      }
    }

    // Stat point badge on menu button
    const menuBtn = document.getElementById('btn-menu');
    if (menuBtn) {
      menuBtn.classList.toggle('has-badge', state.statPoints > 0);
    }

    // Active quest tracker
    const qEl = document.getElementById('hud-quest-text');
    if (qEl) {
      const activeList = Object.values(quests).filter(q => q.status === 'active' || q.status === 'ready');
      const side = activeList.find(q => q.type === 'side' && q.status === 'ready')
        || activeList.find(q => q.type === 'side' && q.status === 'active')
        || activeList[0];
      if (side) {
        const prog = side.status === 'ready' ? 'Retourner voir le PNJ !' : (side.goal > 1 ? `(${side.progress}/${side.goal})` : '');
        qEl.textContent = `${side.title} ${prog}`;
      } else {
        qEl.textContent = 'Explorer Valombre';
      }
    }

    // Compass
    if (compassInfo) {
      const arrow = document.getElementById('compass-arrow');
      const dist = document.getElementById('compass-dist');
      if (arrow) arrow.style.transform = `rotate(${compassInfo.angleDeg}deg)`;
      if (dist) dist.textContent = `${compassInfo.label} · ${Math.round(compassInfo.dist)}m`;
    }

    // Boss bar
    const bossHud = document.getElementById('boss-hud');
    if (bossHud) {
      if (boss && boss.alive && this.game.bossEngaged) {
        bossHud.classList.remove('hidden');
        document.getElementById('boss-name').textContent = boss.phase === 2 ? `${boss.name} (Phase II)` : boss.name;
        setBar('bar-boss', boss.hp, boss.maxHp);
      } else {
        bossHud.classList.add('hidden');
      }
    }

    // Contextual interact button
    const interBtn = document.getElementById('btn-interact');
    const interLabel = document.getElementById('interact-label');
    if (interBtn && interLabel) {
      if (interactTarget) {
        interBtn.classList.remove('hidden');
        interLabel.textContent = interactTarget.shortLabel || 'Interagir';
      } else {
        interBtn.classList.add('hidden');
      }
    }
  }

  spawnDamageNumber(worldPos, text, color = '#ffffff', camera) {
    if (!this.dmgLayer || !camera) return;
    const v = worldPos.clone();
    v.project(camera);
    if (v.z > 1) return;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'dmg-num';
    el.textContent = text;
    el.style.left = `${x + (Math.random() - 0.5) * 26}px`;
    el.style.top = `${y - 12}px`;
    el.style.color = color;
    this.dmgLayer.appendChild(el);
    setTimeout(() => el.remove(), 820);
  }

  openDialogue(speaker, role, text, actions = []) {
    this.game.paused = true;
    document.getElementById('dlg-speaker').textContent = speaker;
    document.getElementById('dlg-role').textContent = role;
    document.getElementById('dlg-text').textContent = text;
    const actBox = document.getElementById('dlg-actions');
    actBox.innerHTML = '';
    actions.forEach(a => {
      const b = document.createElement('button');
      b.className = `ui-btn ${a.primary ? 'primary' : ''} ${a.gold ? 'gold' : ''}`;
      b.textContent = a.label;
      b.addEventListener('click', () => {
        this.game.audio.click();
        a.onClick();
      });
      actBox.appendChild(b);
    });
    this.showOverlay('dialogue-modal');
  }

  closeDialogue() {
    this.hideOverlay('dialogue-modal');
    this.game.paused = false;
  }

  openMenu(tab = 'inv') {
    this.game.paused = true;
    this.showOverlay('menu-modal');
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    ['inv', 'quests', 'settings'].forEach(t => {
      const p = document.getElementById(`tab-${t}`);
      if (p) p.classList.toggle('hidden', t !== tab);
    });
    if (tab === 'inv') this.renderInventory();
    if (tab === 'quests') this.renderQuests();
    if (tab === 'settings') this.renderSettings();
  }

  closeModal() {
    this.hideOverlay('menu-modal');
    this.game.paused = false;
  }

  renderInventory() {
    const s = this.game.state;
    const statsEl = document.getElementById('inv-stats');
    const atkTotal = s.baseAtk + (ITEMS[s.weapon]?.atk || 0);
    const defTotal = s.baseDef + (ITEMS[s.armor]?.def || 0);
    statsEl.innerHTML = `
      <div class="stat-row"><span>Niveau</span><strong>${s.level}</strong></div>
      <div class="stat-row"><span>PV</span><strong>${Math.ceil(s.hp)} / ${s.maxHp}</strong></div>
      <div class="stat-row"><span>Endurance</span><strong>${Math.ceil(s.sta)} / ${s.maxSta}</strong></div>
      <div class="stat-row"><span>Attaque</span><strong>${atkTotal}</strong></div>
      <div class="stat-row"><span>Défense</span><strong>${defTotal}</strong></div>
      <div class="stat-row"><span>Or</span><strong class="gold-txt">${s.gold}</strong></div>
    `;

    // Stat upgrade buttons
    const upEl = document.getElementById('inv-upgrades');
    if (s.statPoints > 0) {
      upEl.innerHTML = `<div class="up-title">Points à répartir : <strong>${s.statPoints}</strong></div>
        <div class="up-grid">
          <button class="ui-btn small" data-stat="hp">+20 PV</button>
          <button class="ui-btn small" data-stat="atk">+3 ATK</button>
          <button class="ui-btn small" data-stat="def">+2 DEF</button>
          <button class="ui-btn small" data-stat="sta">+15 END</button>
        </div>`;
      upEl.querySelectorAll('button').forEach(b => {
        b.addEventListener('click', () => {
          this.game.audio.levelUp();
          this.game.spendStatPoint(b.dataset.stat);
          this.renderInventory();
        });
      });
    } else {
      upEl.innerHTML = '';
    }

    // Items list
    const listEl = document.getElementById('inv-items');
    listEl.innerHTML = '';
    s.ownedItems.forEach(id => {
      const it = ITEMS[id];
      if (!it) return;
      const equipped = s.weapon === id || s.armor === id;
      const card = document.createElement('div');
      card.className = `item-card ${equipped ? 'equipped' : ''} ${it.legendary ? 'legendary' : ''}`;
      card.innerHTML = `
        <div>
          <div class="item-name">${it.name}</div>
          <div class="item-sub">${it.type === 'weapon' ? `ATK +${it.atk}` : `DEF +${it.def}`} · ${it.desc}</div>
        </div>
        <button class="ui-btn small ${equipped ? '' : 'primary'}">${equipped ? 'Équipé' : 'Équiper'}</button>
      `;
      if (!equipped) {
        card.querySelector('button').addEventListener('click', () => {
          this.game.audio.click();
          this.game.equipItem(id);
          this.renderInventory();
        });
      }
      listEl.appendChild(card);
    });

    // Potion quick use inside inventory
    const pCard = document.createElement('div');
    pCard.className = 'item-card';
    pCard.innerHTML = `
      <div>
        <div class="item-name">Potion de soin (×${s.potions})</div>
        <div class="item-sub">Restaure 60% des PV max.</div>
      </div>
      <button class="ui-btn small gold" ${s.potions <= 0 ? 'disabled' : ''}>Boire</button>
    `;
    pCard.querySelector('button').addEventListener('click', () => {
      this.game.usePotion();
      this.renderInventory();
    });
    listEl.appendChild(pCard);
  }

  renderQuests() {
    const box = document.getElementById('quest-list');
    box.innerHTML = '';
    Object.values(this.game.quests).forEach(q => {
      const statusLabel = {
        available: 'Disponible',
        active: 'En cours',
        ready: 'À valider !',
        done: 'Terminée',
      }[q.status] || q.status;
      const div = document.createElement('div');
      div.className = `quest-card ${q.status}`;
      div.innerHTML = `
        <div class="q-head">
          <strong>${q.type === 'main' ? '★ ' : ''}${q.title}</strong>
          <span class="q-badge ${q.status}">${statusLabel}</span>
        </div>
        <div class="q-obj">${q.objectiveText}${q.goal > 1 ? ` (${q.progress}/${q.goal})` : ''}</div>
        <div class="q-meta">PNJ : ${q.giver} · Récompense : ${q.rewardText}</div>
      `;
      box.appendChild(div);
    });
  }

  renderSettings() {
    document.querySelectorAll('.qual-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.q === this.game.quality);
    });
    const saveBtn = document.getElementById('btn-manual-save');
    if (saveBtn && !saveBtn.dataset.bound) {
      saveBtn.dataset.bound = '1';
      saveBtn.addEventListener('click', () => {
        this.game.saveGame();
        this.toast('Partie sauvegardée !');
      });
    }
    const resetBtn = document.getElementById('btn-reset-save');
    if (resetBtn && !resetBtn.dataset.bound) {
      resetBtn.dataset.bound = '1';
      resetBtn.addEventListener('click', () => {
        this.closeModal();
        this.game.startNewGame();
      });
    }
  }

  openShop() {
    const s = this.game.state;
    const items = [
      { id: 'potion', name: 'Potion de soin', sub: 'Restaure 60% PV', cost: POTION_COST },
      ...['w_cyan', 'w_runic', 'a_moss', 'a_obsidian'].map(id => {
        const it = ITEMS[id];
        return { id, name: it.name, sub: `${it.type === 'weapon' ? 'ATK +' + it.atk : 'DEF +' + it.def} — ${it.desc}`, cost: it.cost, owned: s.ownedItems.includes(id) };
      }),
    ];
    const actions = items.map(it => ({
      label: it.owned ? `${it.name} (Possédé)` : `${it.name} (${it.cost} Or)`,
      gold: !it.owned && it.id !== 'potion',
      primary: it.id === 'potion',
      onClick: () => {
        if (it.owned) { this.toast('Déjà dans votre inventaire.'); return; }
        if (s.gold < it.cost) { this.toast("Pas assez d'or !"); return; }
        s.gold -= it.cost;
        if (it.id === 'potion') {
          s.potions++;
          this.game.audio.potion();
          this.toast('Potion achetée !');
        } else {
          s.ownedItems.push(it.id);
          this.game.equipItem(it.id);
          this.game.audio.chest();
          this.toast(`${it.name} acheté et équipé !`);
        }
        this.game.saveGame();
        this.openShop(); // refresh
      },
    }));
    actions.push({ label: 'Fermer', onClick: () => this.closeDialogue() });
    this.openDialogue(
      'Forgeron Torin',
      'Marchand & Forgeron',
      `Bienvenue au comptoir, voyageur ! Vous avez ${s.gold} Or. Choisissez votre équipement :`,
      actions
    );
  }
}
