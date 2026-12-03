import Phaser from "phaser";
import studentSprites from "../../assets/player-spritesheet-4dir.png";
import internSprites from "../../assets/intern-spritesheet-4dir.png";
import seniorSprites from "../../assets/senior-spritesheet-4dir.png";
import ramTokenImage from "../../assets/ram-token.png";
import { levelName } from "./economy";

const CANVAS_SIZE = 600;
const BORDER_THICKNESS = 24;
const ARENA_X = BORDER_THICKNESS;
const ARENA_Y = BORDER_THICKNESS;
const ARENA_SIZE = CANVAS_SIZE - BORDER_THICKNESS * 2;

const CHARACTER_FRAME_WIDTH = 96;
const CHARACTER_FRAME_HEIGHT = 168;
const CHARACTER_SCALE = 0.5;
const CHARACTER_IDLE_FRAME = 0;
const MERGE_DISTANCE = 56;
const MIN_SPAWN_SPACING = 76;
const TOKEN_TEXTURE_KEY = "ram-token";
const TOKEN_DISPLAY_WIDTH = 40;
const TOKEN_SPAWN_MIN_DISTANCE = 48;
const TOKEN_SPAWN_MAX_DISTANCE = 76;
const TOKEN_ARENA_PADDING = 8;
const CHARACTER_TYPES = [
  { key: "student", path: studentSprites },
  { key: "intern", path: internSprites },
  { key: "senior", path: seniorSprites },
];

const COLORS = {
  background: 0x0b1220,
  grid: 0x162238,
  border: 0x334155,
  borderInnerLine: 0x64748b,
  borderHit: 0x38bdf8,
  dragTint: 0xe0f2fe,
  mergeHighlightTint: 0xfca5a5,
};

class SquareArenaScene extends Phaser.Scene {
  constructor({ state, onMerge }) {
    super("SquareArenaScene");
    this.characters = [];
    this.walls = {};
    this.wallTimers = {};
    this.mergeTarget = null;
    this.pendingMerge = null;
    this.state = state;
    this.onMerge = onMerge;
  }

  preload() {
    for (const { key, path } of CHARACTER_TYPES) {
      this.load.spritesheet(key, path, {
        frameWidth: CHARACTER_FRAME_WIDTH,
        frameHeight: CHARACTER_FRAME_HEIGHT,
      });
    }
    this.load.image(TOKEN_TEXTURE_KEY, ramTokenImage);
  }

  create() {
    this.input.topOnly = true;
    this.drawArenaBackground();
    this.createSquareBorder();
    this.configureDragControls();
    this.ready = true;
    this.applyState(false);
  }

  updateState(state) {
    this.state = state;
    if (this.ready) this.applyState(true);
  }

  applyState(animate) {
    const { roster, blockNumber, production, purchase } = this.state;
    if (!this.pendingMerge && (this.mergeBlock === undefined || blockNumber >= this.mergeBlock)) {
      const hasNewPurchase = Boolean(
        purchase && purchase !== this.lastPurchase && blockNumber >= purchase.blockNumber,
      );
      const spawned = this.reconcileRoster(roster, animate);
      if (hasNewPurchase) {
        this.lastPurchase = purchase;
        const target =
          spawned.findLast((character) => character.getData("level") === purchase.level) ??
          this.characters.findLast((character) => character.getData("level") === purchase.level);
        if (target) {
          this.showFloatingText(target.x, target.y - 44, `+1 ${levelName(purchase.level)}`, "#4ade80");
        }
      }
    }
    if (production && production !== this.lastProduction) {
      this.lastProduction = production;
      this.showProduction(production.amount);
    }
  }

  reconcileRoster(roster, animate) {
    const halfWidth = (CHARACTER_FRAME_WIDTH * CHARACTER_SCALE) / 2;
    const halfHeight = (CHARACTER_FRAME_HEIGHT * CHARACTER_SCALE) / 2;
    const spawned = [];
    roster.forEach((count, index) => {
      const level = index + 1;
      const present = this.characters.filter((character) => character.getData("level") === level);
      while (present.length > count) {
        this.destroyCharacter(present.pop());
      }
      while (present.length < count) {
        const { x, y } = this.findSpawnPosition(halfWidth, halfHeight);
        const created = this.createCharacter(level, x, y, animate);
        present.push(created);
        spawned.push(created);
      }
    });
    return spawned;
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

  createCharacter(level, x, y, animate) {
    const characterType = CHARACTER_TYPES[Math.min(level, CHARACTER_TYPES.length) - 1];
    const halfWidth = (CHARACTER_FRAME_WIDTH * CHARACTER_SCALE) / 2;
    const halfHeight = (CHARACTER_FRAME_HEIGHT * CHARACTER_SCALE) / 2;
    const bounds = this.getCharacterBounds(halfWidth, halfHeight);
    const sprite = this.add
      .sprite(
        Phaser.Math.Clamp(x, bounds.minX, bounds.maxX),
        Phaser.Math.Clamp(y, bounds.minY, bounds.maxY),
        characterType.key,
        CHARACTER_IDLE_FRAME,
      )
      .setScale(animate ? 0.1 : CHARACTER_SCALE)
      .setDepth(4);

    sprite.setData({ level, halfWidth, halfHeight });
    sprite.setInteractive({ draggable: true, useHandCursor: true });
    this.characters.push(sprite);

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
    if (this.mergeTarget === character) this.mergeTarget = null;
    if (this.draggedCharacter === character) {
      this.draggedCharacter = null;
      this.setCharacterHighlight(this.mergeTarget, "idle");
      this.mergeTarget = null;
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

  setCharacterHighlight(character, state) {
    if (!character?.active) return;

    if (state === "drag") {
      character.setScale(CHARACTER_SCALE * 1.05).setTint(COLORS.dragTint);
    } else if (state === "mergeTarget") {
      character.setScale(CHARACTER_SCALE * 1.08).setTint(COLORS.mergeHighlightTint);
    } else {
      character.setScale(CHARACTER_SCALE).clearTint();
    }
  }

  findMergeCandidate(draggedCharacter) {
    const level = draggedCharacter.getData("level");
    if (!this.state.canMerge || this.pendingMerge || level >= this.state.lastLevel) return null;

    let closest = null;
    let closestDistance = MERGE_DISTANCE;
    for (const candidate of this.characters) {
      if (candidate === draggedCharacter || !candidate.active || candidate.getData("level") !== level) continue;
      const distance = Phaser.Math.Distance.Between(draggedCharacter.x, draggedCharacter.y, candidate.x, candidate.y);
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

  isPendingCharacter(character) {
    return this.pendingMerge?.dragged === character || this.pendingMerge?.target === character;
  }

  async requestMerge(dragged, target) {
    const pending = { dragged, target };
    this.pendingMerge = pending;
    this.setCharacterHighlight(dragged, "mergeTarget");
    this.setCharacterHighlight(target, "mergeTarget");

    try {
      const result = await this.onMerge(dragged.getData("level"));
      if (this.pendingMerge !== pending) return;
      if (result) {
        const { x, y } = target;
        this.mergeBlock = result.blockNumber;
        this.destroyCharacter(dragged);
        this.destroyCharacter(target);
        const evolved = this.createCharacter(result.level, x, y, true);
        this.showFloatingText(evolved.x, evolved.y - 44, levelName(result.level), "#38bdf8");
      }
    } finally {
      if (this.pendingMerge === pending) {
        this.pendingMerge = null;
        if (dragged.active) {
          const { x, y } = dragged.getData("dragOrigin");
          dragged.setPosition(x, y);
          this.setCharacterHighlight(dragged, "idle");
        }
        this.setCharacterHighlight(target, "idle");
        this.applyState(true);
      }
    }
  }

  configureDragControls() {
    this.input.on("dragstart", (_pointer, gameObject) => {
      if (!gameObject.active || this.draggedCharacter || this.isPendingCharacter(gameObject)) return;
      this.draggedCharacter = gameObject;
      this.tweens.killTweensOf(gameObject);
      gameObject.setData("dragOrigin", { x: gameObject.x, y: gameObject.y });
      gameObject.setDepth(6);
      this.setCharacterHighlight(gameObject, "drag");
    });

    this.input.on("drag", (_pointer, gameObject, dragX, dragY) => {
      if (this.draggedCharacter !== gameObject || !gameObject.active) return;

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
      if (this.draggedCharacter !== gameObject) return;
      this.draggedCharacter = null;
      if (!gameObject.active) return;
      const target = this.findMergeCandidate(gameObject);
      this.setCharacterHighlight(this.mergeTarget, "idle");
      this.mergeTarget = null;
      gameObject.setDepth(4);
      this.setCharacterHighlight(gameObject, "idle");

      if (target) void this.requestMerge(gameObject, target);
    });
  }

  showProduction(amount) {
    const character = Phaser.Utils.Array.GetRandom(this.characters);
    if (!character) return;

    const token = this.add
      .image(character.x, character.y, TOKEN_TEXTURE_KEY)
      .setDepth(10);
    const targetScale = TOKEN_DISPLAY_WIDTH / token.width;
    const halfTokenWidth = (token.width * targetScale) / 2;
    const halfTokenHeight = (token.height * targetScale) / 2;
    token.setScale(targetScale * 0.2);

    const minX = ARENA_X + halfTokenWidth + TOKEN_ARENA_PADDING;
    const maxX = ARENA_X + ARENA_SIZE - halfTokenWidth - TOKEN_ARENA_PADDING;
    const minY = ARENA_Y + halfTokenHeight + TOKEN_ARENA_PADDING;
    const maxY = ARENA_Y + ARENA_SIZE - halfTokenHeight - TOKEN_ARENA_PADDING;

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

    this.tweens.add({
      targets: token,
      x: targetX,
      y: targetY,
      scale: targetScale,
      duration: 280,
      ease: "Back.easeOut",
      onComplete: () => {
        this.showFloatingText(targetX, targetY - halfTokenHeight - 8, `+${amount} RAM`, "#fde047");
        this.tweens.add({
          targets: token,
          alpha: 0,
          delay: 430,
          duration: 220,
          onComplete: () => token.destroy(),
        });
      },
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

}

/**
 * @param {HTMLElement} parent
 * @param {{ state: import("./ArenaCanvas").ArenaSceneState, onMerge: import("./ArenaCanvas").MergeRequest }} options
 */
export function createArena(parent, options) {
  const scene = new SquareArenaScene(options);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: CANVAS_SIZE,
    height: CANVAS_SIZE,
    parent,
    backgroundColor: "#0b1220",
    scale: { mode: Phaser.Scale.FIT },
    scene: [scene],
  });

  return {
    update: (/** @type {import("./ArenaCanvas").ArenaSceneState} */ state) => scene.updateState(state),
    destroy() {
      scene.ready = false;
      scene.pendingMerge = null;
      return new Promise((resolve) => {
        game.events.once(Phaser.Core.Events.DESTROY, resolve);
        game.destroy(true);
      });
    },
  };
}
