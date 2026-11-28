import Phaser from "phaser";
import studentSprites from "../../assets/player-spritesheet-4dir.png";
import internSprites from "../../assets/intern-spritesheet-4dir.png";
import seniorSprites from "../../assets/senior-spritesheet-4dir.png";

const CANVAS_SIZE = 600;
const BORDER_THICKNESS = 24;
const ARENA_X = BORDER_THICKNESS;
const ARENA_Y = BORDER_THICKNESS;
const ARENA_SIZE = CANVAS_SIZE - BORDER_THICKNESS * 2;

const CHARACTER_FRAME_WIDTH = 96;
const CHARACTER_FRAME_HEIGHT = 168;
const CHARACTER_SCALE = 0.5;
const CHARACTER_IDLE_FRAME = 0;

const STUDENT_EMISSION_INTERVAL_MS = 2 * 60 * 1000; // 2 minutos
const INTERN_EMISSION_INTERVAL_MS = 1 * 60 * 1000; // 1 minuto
const SENIOR_EMISSION_INTERVAL_MS = 30 * 1000; // 30 segundos

const MERGE_DISTANCE = 56;
const MIN_SPAWN_SPACING = 76;

const TOKEN_SIZE = 24;
const TOKEN_VALUE = 1;
const TOKEN_SPAWN_MIN_DISTANCE = 48;
const TOKEN_SPAWN_MAX_DISTANCE = 76;
const TOKEN_ARENA_PADDING = 8;

const CHARACTER_TYPES = {
  student: {
    kind: "student",
    spriteKey: "student",
    spritesheetPath: studentSprites,
    emissionIntervalMs: STUDENT_EMISSION_INTERVAL_MS,
    nextKind: "intern",
    evolveFloatingText: "Evoluiu! Estagiário (1 RAM/min)",
    evolveFloatingColor: "#38bdf8",
    evolveStatusMessage: "Dois Estudantes evoluíram para um Estagiário!",
  },
  intern: {
    kind: "intern",
    spriteKey: "intern",
    spritesheetPath: internSprites,
    emissionIntervalMs: INTERN_EMISSION_INTERVAL_MS,
    nextKind: "senior",
    evolveFloatingText: "Evoluiu! Sênior (1 RAM/30s)",
    evolveFloatingColor: "#facc15",
    evolveStatusMessage: "Dois Estagiários evoluíram para um Sênior!",
  },
  senior: {
    kind: "senior",
    spriteKey: "senior",
    spritesheetPath: seniorSprites,
    emissionIntervalMs: SENIOR_EMISSION_INTERVAL_MS,
    nextKind: null,
  },
};

const COLORS = {
  background: 0x0b1220,
  grid: 0x162238,
  border: 0x334155,
  borderInnerLine: 0x64748b,
  borderHit: 0x38bdf8,
  dragTint: 0xe0f2fe,
  mergeHighlightTint: 0xfca5a5,
  tokenFill: 0xfacc15,
  tokenHover: 0xfde047,
  tokenStroke: 0xfef9c3,
};

class SquareArenaScene extends Phaser.Scene {
  constructor(callbacks) {
    super("SquareArenaScene");
    this.characters = [];
    this.tokens = new Set();
    this.walls = {};
    this.wallTimers = {};
    this.mergeTarget = null;
    this.callbacks = callbacks;
    this.lastCountdown = undefined;
  }

  preload() {
    for (const characterType of Object.values(CHARACTER_TYPES)) {
      this.load.spritesheet(characterType.spriteKey, characterType.spritesheetPath, {
        frameWidth: CHARACTER_FRAME_WIDTH,
        frameHeight: CHARACTER_FRAME_HEIGHT,
      });
    }
  }

  create() {
    this.input.topOnly = true;

    this.drawArenaBackground();
    this.createSquareBorder();
    this.createCharacter("student", CANVAS_SIZE / 2, CANVAS_SIZE / 2, false);
    this.configureDragControls();
    this.publishCounts();
    this.update();
    this.callbacks.onReady(() => this.spawnStudent());
  }

  drawArenaBackground() {
    this.add
      .rectangle(
        CANVAS_SIZE / 2,
        CANVAS_SIZE / 2,
        ARENA_SIZE,
        ARENA_SIZE,
        COLORS.background
      )
      .setDepth(0);

    const grid = this.add.graphics().setDepth(1);
    grid.lineStyle(1, COLORS.grid, 0.8);

    const step = 46;
    for (let offset = step; offset < ARENA_SIZE; offset += step) {
      grid.lineBetween(
        ARENA_X + offset,
        ARENA_Y,
        ARENA_X + offset,
        ARENA_Y + ARENA_SIZE
      );
      grid.lineBetween(
        ARENA_X,
        ARENA_Y + offset,
        ARENA_X + ARENA_SIZE,
        ARENA_Y + offset
      );
    }
  }

  createSquareBorder() {
    const halfCanvas = CANVAS_SIZE / 2;
    const halfBorder = BORDER_THICKNESS / 2;

    this.walls = {
      up: this.add
        .rectangle(halfCanvas, halfBorder, CANVAS_SIZE, BORDER_THICKNESS, COLORS.border)
        .setDepth(2),
      down: this.add
        .rectangle(
          halfCanvas,
          CANVAS_SIZE - halfBorder,
          CANVAS_SIZE,
          BORDER_THICKNESS,
          COLORS.border
        )
        .setDepth(2),
      left: this.add
        .rectangle(halfBorder, halfCanvas, BORDER_THICKNESS, CANVAS_SIZE, COLORS.border)
        .setDepth(2),
      right: this.add
        .rectangle(
          CANVAS_SIZE - halfBorder,
          halfCanvas,
          BORDER_THICKNESS,
          CANVAS_SIZE,
          COLORS.border
        )
        .setDepth(2),
    };

    const innerOutline = this.add.graphics().setDepth(3);
    innerOutline.lineStyle(2, COLORS.borderInnerLine, 1);
    innerOutline.strokeRect(
      ARENA_X - 1,
      ARENA_Y - 1,
      ARENA_SIZE + 2,
      ARENA_SIZE + 2
    );
  }

  getCharacterBounds(halfWidth, halfHeight) {
    return {
      minX: ARENA_X + halfWidth,
      maxX: ARENA_X + ARENA_SIZE - halfWidth,
      minY: ARENA_Y + halfHeight,
      maxY: ARENA_Y + ARENA_SIZE - halfHeight,
    };
  }

  attachCharacterBehavior(character, config) {
    const { kind, baseScale, halfWidth, halfHeight, emissionIntervalMs } = config;

    character.setData("type", "character");
    character.setData("characterKind", kind);
    character.setData("baseScale", baseScale);
    character.setData("halfWidth", halfWidth);
    character.setData("halfHeight", halfHeight);
    character.setData("emissionIntervalMs", emissionIntervalMs);

    character.setInteractive({
      draggable: true,
      useHandCursor: true,
    });

    const emissionTimer = this.time.addEvent({
      delay: emissionIntervalMs,
      loop: true,
      callback: () => {
        if (character.active) {
          this.spawnTokenNear(character);
        }
      },
    });
    character.setData("emissionTimer", emissionTimer);

    this.characters.push(character);
    return character;
  }

  createCharacter(kind, x, y, animate = true) {
    const characterType = CHARACTER_TYPES[kind];
    if (!characterType) {
      throw new Error(`Tipo de personagem desconhecido: ${kind}`);
    }

    const halfWidth = (CHARACTER_FRAME_WIDTH * CHARACTER_SCALE) / 2;
    const halfHeight = (CHARACTER_FRAME_HEIGHT * CHARACTER_SCALE) / 2;
    const bounds = this.getCharacterBounds(halfWidth, halfHeight);
    const clampedX = Phaser.Math.Clamp(x, bounds.minX, bounds.maxX);
    const clampedY = Phaser.Math.Clamp(y, bounds.minY, bounds.maxY);

    const sprite = this.add
      .sprite(clampedX, clampedY, characterType.spriteKey, CHARACTER_IDLE_FRAME)
      .setScale(animate ? 0.1 : CHARACTER_SCALE)
      .setDepth(4);

    this.attachCharacterBehavior(sprite, {
      kind: characterType.kind,
      baseScale: CHARACTER_SCALE,
      halfWidth,
      halfHeight,
      emissionIntervalMs: characterType.emissionIntervalMs,
    });

    if (animate) {
      this.tweens.add({
        targets: sprite,
        scale: CHARACTER_SCALE,
        duration: 240,
        ease: "Back.easeOut",
      });
    }

    return sprite;
  }

  destroyCharacter(character) {
    const emissionTimer = character.getData("emissionTimer");
    if (emissionTimer) {
      emissionTimer.remove(false);
    }

    this.tweens.killTweensOf(character);
    this.characters = this.characters.filter((item) => item !== character);
    character.destroy();
  }

  findSpawnPosition(halfWidth, halfHeight) {
    const padding = 12;
    const bounds = this.getCharacterBounds(halfWidth + padding, halfHeight + padding);

    let bestPos = { x: CANVAS_SIZE / 2, y: CANVAS_SIZE / 2 };
    let bestMinDist = -1;

    for (let attempt = 0; attempt < 30; attempt++) {
      const candidateX = Phaser.Math.FloatBetween(bounds.minX, bounds.maxX);
      const candidateY = Phaser.Math.FloatBetween(bounds.minY, bounds.maxY);

      if (this.characters.length === 0) {
        return { x: candidateX, y: candidateY };
      }

      let minDist = Infinity;
      for (const character of this.characters) {
        const dist = Phaser.Math.Distance.Between(
          candidateX,
          candidateY,
          character.x,
          character.y
        );
        if (dist < minDist) {
          minDist = dist;
        }
      }

      if (minDist >= MIN_SPAWN_SPACING) {
        return { x: candidateX, y: candidateY };
      }

      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestPos = { x: candidateX, y: candidateY };
      }
    }

    return bestPos;
  }

  spawnStudent() {
    const halfWidth = (CHARACTER_FRAME_WIDTH * CHARACTER_SCALE) / 2;
    const halfHeight = (CHARACTER_FRAME_HEIGHT * CHARACTER_SCALE) / 2;
    const pos = this.findSpawnPosition(halfWidth, halfHeight);

    const student = this.createCharacter("student", pos.x, pos.y);
    this.showFloatingText(student.x, student.y - 44, "Novo Estudante!", "#38bdf8");
    this.publishCounts();
  }

  setCharacterHighlight(character, state) {
    if (!character || !character.active) {
      return;
    }

    const baseScale = character.getData("baseScale") ?? CHARACTER_SCALE;

    if (state === "drag") {
      character.setScale(baseScale * 1.05);
      if (typeof character.setTint === "function") {
        character.setTint(COLORS.dragTint);
      }
      return;
    }

    if (state === "mergeTarget") {
      character.setScale(baseScale * 1.08);
      if (typeof character.setTint === "function") {
        character.setTint(COLORS.mergeHighlightTint);
      }
      return;
    }

    character.setScale(baseScale);
    if (typeof character.clearTint === "function") {
      character.clearTint();
    }
  }

  canMergeCharacters(characterA, characterB) {
    if (
      !characterA ||
      !characterB ||
      characterA === characterB ||
      !characterA.active ||
      !characterB.active
    ) {
      return false;
    }

    const kindA = characterA.getData("characterKind");
    const kindB = characterB.getData("characterKind");
    if (!kindA || kindA !== kindB) {
      return false;
    }

    return Boolean(CHARACTER_TYPES[kindA]?.nextKind);
  }

  findMergeCandidate(draggedCharacter) {
    const draggedKind = draggedCharacter.getData("characterKind");
    if (!CHARACTER_TYPES[draggedKind]?.nextKind) {
      return null;
    }

    let closest = null;
    let closestDistance = MERGE_DISTANCE;

    for (const candidate of this.characters) {
      if (!this.canMergeCharacters(draggedCharacter, candidate)) {
        continue;
      }

      const distance = Phaser.Math.Distance.Between(
        draggedCharacter.x,
        draggedCharacter.y,
        candidate.x,
        candidate.y
      );

      if (distance <= closestDistance) {
        closest = candidate;
        closestDistance = distance;
      }
    }

    return closest;
  }

  updateMergeTarget(draggedCharacter) {
    const nextTarget = this.findMergeCandidate(draggedCharacter);
    if (nextTarget === this.mergeTarget) {
      return;
    }

    if (this.mergeTarget) {
      this.setCharacterHighlight(this.mergeTarget, "idle");
    }

    this.mergeTarget = nextTarget;

    if (this.mergeTarget) {
      this.setCharacterHighlight(this.mergeTarget, "mergeTarget");
    }
  }

  mergeCharacters(characterA, characterB) {
    const kind = characterA.getData("characterKind");
    const characterType = CHARACTER_TYPES[kind];
    if (!characterType || !characterType.nextKind) {
      return;
    }

    const mergeX = characterB.x;
    const mergeY = characterB.y;

    this.destroyCharacter(characterA);
    this.destroyCharacter(characterB);

    const evolved = this.createCharacter(characterType.nextKind, mergeX, mergeY, true);
    this.showFloatingText(
      evolved.x,
      evolved.y - 44,
      characterType.evolveFloatingText,
      characterType.evolveFloatingColor
    );
    this.callbacks.onEvolution(characterType.evolveStatusMessage);
    this.publishCounts();
  }

  configureDragControls() {
    this.input.on("dragstart", (_pointer, gameObject) => {
      if (gameObject.getData("type") !== "character") {
        return;
      }
      this.tweens.killTweensOf(gameObject);
      gameObject.setDepth(6);
      this.setCharacterHighlight(gameObject, "drag");
    });

    this.input.on("drag", (_pointer, gameObject, dragX, dragY) => {
      if (gameObject.getData("type") !== "character") {
        return;
      }

      const halfWidth = gameObject.getData("halfWidth");
      const halfHeight = gameObject.getData("halfHeight");
      const { minX, maxX, minY, maxY } = this.getCharacterBounds(halfWidth, halfHeight);

      const clampedX = Phaser.Math.Clamp(dragX, minX, maxX);
      const clampedY = Phaser.Math.Clamp(dragY, minY, maxY);

      if (dragX < minX) this.flashWall("left");
      if (dragX > maxX) this.flashWall("right");
      if (dragY < minY) this.flashWall("up");
      if (dragY > maxY) this.flashWall("down");

      gameObject.setPosition(clampedX, clampedY);
      this.updateMergeTarget(gameObject);
    });

    this.input.on("dragend", (_pointer, gameObject) => {
      if (gameObject.getData("type") !== "character") {
        return;
      }

      const target = this.mergeTarget;
      this.mergeTarget = null;

      if (target) {
        this.setCharacterHighlight(target, "idle");
      }

      gameObject.setDepth(4);
      this.setCharacterHighlight(gameObject, "idle");

      if (target && this.canMergeCharacters(gameObject, target)) {
        this.mergeCharacters(gameObject, target);
      }
    });
  }

  spawnTokenNear(character) {
    const halfToken = TOKEN_SIZE / 2;
    const minX = ARENA_X + halfToken + TOKEN_ARENA_PADDING;
    const maxX = ARENA_X + ARENA_SIZE - halfToken - TOKEN_ARENA_PADDING;
    const minY = ARENA_Y + halfToken + TOKEN_ARENA_PADDING;
    const maxY = ARENA_Y + ARENA_SIZE - halfToken - TOKEN_ARENA_PADDING;

    const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
    const distance = Phaser.Math.FloatBetween(
      TOKEN_SPAWN_MIN_DISTANCE,
      TOKEN_SPAWN_MAX_DISTANCE
    );

    const targetX = Phaser.Math.Clamp(
      character.x + Math.cos(angle) * distance,
      minX,
      maxX
    );
    const targetY = Phaser.Math.Clamp(
      character.y + Math.sin(angle) * distance,
      minY,
      maxY
    );

    const token = this.add
      .rectangle(
        character.x,
        character.y,
        TOKEN_SIZE,
        TOKEN_SIZE,
        COLORS.tokenFill
      )
      .setStrokeStyle(2, COLORS.tokenStroke)
      .setDepth(10)
      .setScale(0.2);

    token.setData("type", "token");
    token.setInteractive({ useHandCursor: true });

    this.tokens.add(token);
    this.publishCounts();

    this.tweens.add({
      targets: token,
      x: targetX,
      y: targetY,
      scale: 1,
      duration: 280,
      ease: "Back.easeOut",
      onComplete: () => {
        if (!this.tokens.has(token)) {
          return;
        }
        this.tweens.add({
          targets: token,
          scale: 1.08,
          duration: 700,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      },
    });

    token.on("pointerover", () => {
      if (!this.tokens.has(token)) {
        return;
      }
      token.setFillStyle(COLORS.tokenHover);
    });

    token.on("pointerout", () => {
      if (!this.tokens.has(token)) {
        return;
      }
      token.setFillStyle(COLORS.tokenFill);
    });

    token.on("pointerdown", () => {
      this.collectToken(token);
    });
  }

  collectToken(token) {
    if (!this.tokens.has(token)) {
      return;
    }

    this.tokens.delete(token);
    token.disableInteractive();
    this.tweens.killTweensOf(token);

    this.callbacks.onCollect(TOKEN_VALUE);
    this.publishCounts();

    this.showFloatingText(
      token.x,
      token.y - 10,
      `+${TOKEN_VALUE} RAM`,
      "#fde047"
    );

    this.tweens.add({
      targets: token,
      scale: 1.4,
      alpha: 0,
      duration: 160,
      ease: "Quad.easeOut",
      onComplete: () => token.destroy(),
    });
  }

  showFloatingText(x, y, text, color) {
    const feedback = this.add
      .text(x, y, text, {
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: "14px",
        fontStyle: "bold",
        color,
        stroke: "#0f172a",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(20);

    this.tweens.add({
      targets: feedback,
      y: feedback.y - 28,
      alpha: 0,
      duration: 700,
      ease: "Cubic.easeOut",
      onComplete: () => feedback.destroy(),
    });
  }

  flashWall(side) {
    const wall = this.walls[side];
    if (!wall) {
      return;
    }

    wall.setFillStyle(COLORS.borderHit);

    if (this.wallTimers[side]) {
      this.wallTimers[side].remove(false);
    }

    this.wallTimers[side] = this.time.delayedCall(120, () => {
      wall.setFillStyle(COLORS.border);
      this.wallTimers[side] = null;
    });
  }

  getSoonestEmissionRemaining() {
    let soonest = Infinity;

    for (const character of this.characters) {
      const timer = character.getData("emissionTimer");
      if (!timer) {
        continue;
      }
      const remaining = timer.getRemaining();
      if (remaining < soonest) {
        soonest = remaining;
      }
    }

    return soonest;
  }

  publishCounts() {
    const counts = { student: 0, intern: 0, senior: 0, tokens: this.tokens.size };
    for (const character of this.characters) {
      counts[character.getData("characterKind")] += 1;
    }
    this.callbacks.onCounts(counts);
  }

  update() {
    const remaining = this.getSoonestEmissionRemaining();
    const countdown = Number.isFinite(remaining) ? Math.max(0, Math.ceil(remaining / 1000)) : null;
    if (countdown !== this.lastCountdown) {
      this.lastCountdown = countdown;
      this.callbacks.onCountdown(countdown);
    }
  }
}

/**
 * @param {HTMLElement} parent
 * @param {import("./ArenaCanvas").ArenaEvents} callbacks
 * @returns {{ destroy: () => Promise<void> }}
 */
export function createArena(parent, callbacks) {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: CANVAS_SIZE,
    height: CANVAS_SIZE,
    parent,
    backgroundColor: "#0b1220",
    scale: { mode: Phaser.Scale.FIT },
    scene: [new SquareArenaScene(callbacks)],
  });

  return {
    destroy() {
      return new Promise((resolve) => {
        game.events.once(Phaser.Core.Events.DESTROY, resolve);
        game.destroy(true);
      });
    },
  };
}
