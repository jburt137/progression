/**
 * Davy Base-Form Classical 2D Animator
 *
 * Implements Animator's Survival Kit principles for base-form Davy (no hat/gear):
 *  - Milt Kahl volume-preserving squash & stretch (sx * sy ≈ 1)
 *  - Warner-style Takes & Double Takes (squash antic on 2s -> 1-frame pop -> cushion settle)
 *  - Abe Levitow / Ken Harris figure-8 whip-pattern Laugh & Whip-action eye blinks
 *  - Art Babbitt / Ken Harris head turns with downward arc dip + mid-turn blink
 *  - Art Babbitt counter-swinging arm flurries
 *  - Ken Harris contact-before-squash jumps & bounces
 *  - Expressive multi-part animated eyes (upper/lower lids, brows, tracking pupils, sparkles)
 *
 * Renders onto any 2D CanvasRenderingContext2D (works identically on http:// and file://,
 * and can be uploaded directly to Three.js CanvasTexture with zero CORS issues).
 */

(function (global) {
const DAVY_COSTUMES = {
  base:    { label: 'Base Davy' },
  baby:    { label: 'Baby Davy' },
  page:    { label: 'Page Davy' },
  squire:  { label: 'Squire Davy' },
  knight:  { label: 'Star Knight' },
  mega:    { label: 'Mega Knight' },
  music:   { label: 'Music Davy' },
  pirate:  { label: 'Pirate Davy' },
  king:    { label: 'King Davy' },
  fizzman: { label: 'Fizzman Davy' },
  cosmos:  { label: 'Dr. Cosmos' }
};

const DAVY_ANIMS = {
  idle:        { label: 'Idle + Blinks',   dur: 3.2,  loop: true  },
  happy:       { label: 'Happy Bounce',    dur: 1.1,  loop: true  },
  laugh:       { label: 'Whip Laugh',      dur: 1.35, loop: true  },
  surprise:    { label: 'Surprise Take',   dur: 0.95, loop: false },
  double_take: { label: 'Double Take',     dur: 1.35, loop: false },
  angry:       { label: 'Angry / Fired Up',dur: 1.0,  loop: true  },
  sad:         { label: 'Sad / Hurt',      dur: 1.4,  loop: true  },
  scared:      { label: 'Scared / Low HP', dur: 0.85, loop: true  },
  head_turn:   { label: 'Head Turn + Blink',dur: 1.15,loop: false },
  attack:        { label: 'Attack Lunge',    dur: 0.65, loop: false },
  attack_heart:  { label: 'Heart Slash',     dur: 0.68, loop: false },
  attack_rhythm: { label: 'Rhythm Whip',     dur: 0.72, loop: false },
  attack_mind:   { label: 'Mind Cast',       dur: 0.74, loop: false },
  attack_surge:  { label: 'Surge Blast',     dur: 0.80, loop: false },
  dodge:         { label: 'Dodge Coil',      dur: 0.55, loop: false },
  victory:     { label: 'Victory Flurry',  dur: 1.25, loop: true  },
  flex:        { label: 'Flex / Show Off', dur: 1.45, loop: true  },
  stance:      { label: 'Battle Stance',   dur: 0.95, loop: true  }
};

/* Standard 56-frame sprite sheet layout (8 cols x 7 rows, 256x256 per cell) */
const DAVY_SHEET_SPEC = {
  cols: 8,
  rows: 7,
  cellSize: 256,
  strips: [
    { anim: 'idle',        row: 0, startCol: 0, count: 4, times: [0.0, 0.28, 0.52, 0.78] },
    { anim: 'head_turn',   row: 0, startCol: 4, count: 4, times: [0.05, 0.35, 0.62, 0.95] },
    { anim: 'happy',       row: 1, startCol: 0, count: 4, times: [0.05, 0.24, 0.50, 0.82] },
    { anim: 'laugh',       row: 1, startCol: 4, count: 4, times: [0.08, 0.32, 0.58, 0.82] },
    { anim: 'surprise',    row: 2, startCol: 0, count: 4, times: [0.0, 0.30, 0.45, 0.82] },
    { anim: 'double_take', row: 2, startCol: 4, count: 4, times: [0.08, 0.34, 0.58, 0.88] },
    { anim: 'angry',       row: 3, startCol: 0, count: 4, times: [0.0, 0.25, 0.52, 0.78] },
    { anim: 'sad',         row: 3, startCol: 4, count: 4, times: [0.05, 0.30, 0.58, 0.85] },
    { anim: 'scared',      row: 4, startCol: 0, count: 4, times: [0.0, 0.25, 0.50, 0.75] },
    { anim: 'dodge',       row: 4, startCol: 4, count: 4, times: [0.08, 0.30, 0.58, 0.88] },
    { anim: 'attack',      row: 5, startCol: 0, count: 4, times: [0.08, 0.26, 0.50, 0.82] },
    { anim: 'victory',     row: 5, startCol: 4, count: 4, times: [0.05, 0.30, 0.55, 0.80] },
    { anim: 'flex',        row: 6, startCol: 0, count: 4, times: [0.08, 0.32, 0.56, 0.82] },
    { anim: 'stance',      row: 6, startCol: 4, count: 4, times: [0.0, 0.25, 0.50, 0.75] }
  ]
};

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeOutCubic(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
function easeInOutQuad(t) { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

/* Default neutral pose state */
function basePose() {
  return {
    /* Body transform (volume preserved via sx = 1/sy where appropriate) */
    offsetX: 0,
    offsetY: 0,
    sx: 1,
    sy: 1,
    tilt: 0,          /* whole-body lean in radians */
    headBendX: 0,     /* top star-point bend */
    headBendY: 0,     /* top star-point stretch/droop */
    armLAngle: 0,     /* radians relative to neutral */
    armRAngle: 0,
    armLReach: 1,
    armRReach: 1,
    legLSpread: 0,    /* leg contact/kick offsets */
    legRSpread: 0,
    legLLift: 0,
    legRLift: 0,
    /* Face displacement (Art Babbitt head-turn arc) */
    faceX: 0,
    faceY: 0,
    /* Eyes */
    eyeOpenL: 1,      /* 0 = closed, 1 = normal, 1.35 = wide shock */
    eyeOpenR: 1,
    eyeStyle: 'normal', /* normal | happy | squint | wide | angry | sad | starry | dizzy */
    pupilX: 0,        /* -1..1 */
    pupilY: 0,        /* -1..1 */
    pupilScale: 1,    /* 0.55 = constricted shock/fear, 1.15 = warm/happy */
    lashWhip: 0,      /* -1..1 eyelash whip lag */
    browAngleL: 0,    /* positive = inner down (angry), negative = inner up (sad/worried) */
    browAngleR: 0,
    browLift: 0,      /* -1..1 */
    /* Mouth & Cheeks */
    mouthStyle: 'smile', /* smile | open_smile | laugh | o_shock | frown | wobble | grit | small_o */
    mouthOpen: 0.25,
    cheekAlpha: 0.85,
    cheekScale: 1,
    /* Extras */
    sweatDrop: 0,     /* 0..1 */
    tears: 0,         /* 0..1 */
    angerVein: 0,     /* 0..1 */
    sparkleAura: 0,   /* 0..1 */
    musclePop: 0      /* 0..1.2 cartoon biceps popping out on arms */
  };
}

/**
 * Compute Davy's pose for any animation name and normalized progress p (0..1)
 * plus optional continuous clock `t` for organic eye darts & blinks.
 */
function evaluateDavyPose(animName, p, opts = {}) {
  const pose = basePose();
  const n = ((p % 1) + 1) % 1;
  const lookX = opts.lookX ?? 0;
  const lookY = opts.lookY ?? 0;

  switch (animName) {
    case 'idle': {
      const breath = Math.sin(n * Math.PI * 2);
      pose.sy = 1 + breath * 0.032;
      pose.sx = 1 / pose.sy;
      pose.offsetY = -breath * 2.5;
      pose.headBendX = Math.sin(n * Math.PI * 2 - 0.6) * 4;
      pose.armLAngle = Math.sin(n * Math.PI * 2 - 0.5) * 0.09;
      pose.armRAngle = -Math.sin(n * Math.PI * 2 - 0.5) * 0.09;
      pose.mouthStyle = 'smile';

      /* Curious glance + whip blink around p = 0.48..0.58 and quick double-blink at 0.88 */
      const glance = Math.sin(n * Math.PI * 2) * 0.35;
      pose.pupilX = clamp(lookX || glance, -0.7, 0.7);
      pose.pupilY = clamp(lookY || Math.sin(n * Math.PI * 4) * 0.12, -0.5, 0.5);
      if (n > 0.46 && n < 0.58) {
        const bp = (n - 0.46) / 0.12;
        const close = Math.sin(bp * Math.PI);
        pose.eyeOpenL = pose.eyeOpenR = Math.max(0.04, 1 - close * 1.15);
        pose.lashWhip = Math.cos(bp * Math.PI) * 0.9;
        pose.faceY = close * 2.2;
      } else if (n > 0.86 && n < 0.94) {
        const bp = (n - 0.86) / 0.08;
        const close = Math.sin(bp * Math.PI);
        pose.eyeOpenL = pose.eyeOpenR = Math.max(0.04, 1 - close * 1.15);
        pose.lashWhip = Math.cos(bp * Math.PI) * 0.8;
      }
      break;
    }

    case 'happy': {
      /* Contact-before-squash bounce (Animator's Survival Kit p. 94-95) */
      if (n < 0.18) {
        /* Anticipation squash on ground */
        const k = easeInOutQuad(n / 0.18);
        pose.sy = lerp(1, 0.80, k);
        pose.sx = 1 / pose.sy;
        pose.offsetY = k * 14;
        pose.armLAngle = k * 0.35;
        pose.armRAngle = -k * 0.35;
      } else if (n < 0.68) {
        /* Airborne stretch & happy arc */
        const k = (n - 0.18) / 0.50;
        const arc = Math.sin(k * Math.PI);
        const stretch = Math.sin(k * Math.PI * 2) * 0.12;
        pose.sy = 1 + Math.max(0, arc * 0.14 + Math.abs(stretch) * 0.06);
        pose.sx = 1 / pose.sy;
        pose.offsetY = -arc * 36;
        pose.armLAngle = -0.55 - arc * 0.35;
        pose.armRAngle = 0.55 + arc * 0.35;
        pose.legLLift = arc * 9;
        pose.legRLift = arc * 9;
        pose.tilt = Math.sin(k * Math.PI * 2) * 0.07;
      } else if (n < 0.78) {
        /* Contact frame before squash */
        const k = (n - 0.68) / 0.10;
        pose.sy = lerp(1.08, 0.98, k);
        pose.sx = 1 / pose.sy;
        pose.offsetY = lerp(-4, 2, k);
        pose.armLAngle = lerp(-0.3, 0.15, k);
        pose.armRAngle = lerp(0.3, -0.15, k);
      } else {
        /* Landing squash & cushion settle */
        const k = (n - 0.78) / 0.22;
        const sq = Math.sin(k * Math.PI);
        pose.sy = 1 - sq * 0.18;
        pose.sx = 1 / pose.sy;
        pose.offsetY = sq * 12;
        pose.armLAngle = sq * 0.32;
        pose.armRAngle = -sq * 0.32;
      }
      pose.eyeStyle = 'happy';
      pose.mouthStyle = 'open_smile';
      pose.mouthOpen = 0.75;
      pose.cheekScale = 1.15;
      pose.sparkleAura = 0.55;
      break;
    }

    case 'laugh': {
      /* Abe Levitow / Ken Harris figure-8 whip pattern (p. 302-303) */
      const ang = n * Math.PI * 4; /* 2 laugh cycles per loop */
      const whipX = Math.sin(ang) * 10;
      const whipY = Math.sin(ang * 2) * 7;
      const chortle = Math.abs(Math.sin(ang));
      pose.offsetX = whipX * 0.6;
      pose.offsetY = Math.abs(whipY) * 0.7 + 4;
      pose.sy = 0.94 + chortle * 0.12;
      pose.sx = 1 / pose.sy;
      pose.tilt = Math.sin(ang) * 0.11;
      pose.headBendX = -whipX * 0.9;
      pose.faceX = whipX * 0.5;
      pose.faceY = whipY * 0.45 - 2;
      /* Arms raised & bouncing toward cheeks/tummy */
      pose.armLAngle = 0.65 + Math.sin(ang + 0.5) * 0.28;
      pose.armRAngle = -0.65 - Math.sin(ang + 0.5) * 0.28;
      pose.armLReach = 0.85;
      pose.armRReach = 0.85;
      pose.eyeStyle = 'happy';
      pose.mouthStyle = 'laugh';
      pose.mouthOpen = 0.65 + chortle * 0.35;
      pose.cheekAlpha = 1.0;
      pose.cheekScale = 1.22;
      break;
    }

    case 'surprise': {
      /* Warner-style Take (Animator's Survival Kit p. 287):
         0.00..0.34: squash anticipation DOWN on 2s
         0.34..0.42: sudden POP UP to tall stretch extreme
         0.42..0.62: hold/vibrate at peak
         0.62..1.00: settle down on 1s with arm flurry */
      if (n < 0.34) {
        const k = easeInOutQuad(n / 0.34);
        pose.sy = lerp(1, 0.72, k);
        pose.sx = 1 / pose.sy;
        pose.offsetY = k * 20;
        pose.headBendY = -k * 12;
        pose.eyeOpenL = pose.eyeOpenR = lerp(1, 0.05, k);
        pose.eyeStyle = 'squint';
        pose.faceY = k * 6;
        pose.armLAngle = k * 0.45;
        pose.armRAngle = -k * 0.45;
        pose.mouthStyle = 'grit';
      } else if (n < 0.48) {
        const k = easeOutCubic((n - 0.34) / 0.14);
        pose.sy = lerp(0.72, 1.38, k);
        pose.sx = 1 / Math.sqrt(pose.sy);
        pose.offsetY = lerp(20, -30, k);
        pose.headBendY = k * 16;
        pose.eyeStyle = 'wide';
        pose.eyeOpenL = pose.eyeOpenR = 1.38;
        pose.pupilScale = 0.52;
        pose.browLift = 1.0;
        pose.mouthStyle = 'o_shock';
        pose.mouthOpen = 1.0;
        pose.armLAngle = -0.85 * k;
        pose.armRAngle = 0.85 * k;
        pose.legLLift = k * 14;
        pose.legRLift = k * 14;
      } else {
        const k = easeOutCubic((n - 0.48) / 0.52);
        const settle = Math.sin(k * Math.PI * 2) * (1 - k) * 0.08;
        pose.sy = lerp(1.38, 1.0, k) + settle;
        pose.sx = 1 / Math.sqrt(pose.sy);
        pose.offsetY = lerp(-30, 0, k);
        pose.headBendY = lerp(16, 0, k);
        pose.eyeStyle = 'wide';
        pose.eyeOpenL = pose.eyeOpenR = lerp(1.35, 1.12, k);
        pose.pupilScale = lerp(0.54, 0.78, k);
        pose.browLift = lerp(1.0, 0.45, k);
        pose.mouthStyle = k < 0.55 ? 'o_shock' : 'small_o';
        pose.mouthOpen = lerp(0.95, 0.45, k);
        /* Counter-swinging arm flurry settling (p. 291) */
        const fl = (1 - k) * Math.sin(k * Math.PI * 5);
        pose.armLAngle = -0.5 * (1 - k) + fl * 0.55;
        pose.armRAngle = 0.5 * (1 - k) + fl * 0.55;
      }
      break;
    }

    case 'double_take': {
      /* Page 289 Double Take: glance -> squashed drag across -> vertical pop -> settle */
      if (n < 0.22) {
        const k = easeInOutQuad(n / 0.22);
        pose.faceX = k * 10;
        pose.pupilX = k * 0.75;
        pose.mouthStyle = 'small_o';
      } else if (n < 0.48) {
        /* Squashed drag side-to-side (frames 5-10 on p. 289) */
        const k = (n - 0.22) / 0.26;
        pose.sy = 0.74 - Math.sin(k * Math.PI) * 0.08;
        pose.sx = 1 / pose.sy;
        pose.offsetY = 18;
        pose.offsetX = Math.sin(k * Math.PI * 2) * 14;
        pose.faceX = lerp(10, -10, k);
        pose.eyeStyle = 'squint';
        pose.eyeOpenL = pose.eyeOpenR = 0.1;
        pose.armLAngle = 0.5;
        pose.armRAngle = -0.5;
      } else if (n < 0.64) {
        /* Giant vertical pop (frame 11 on p. 289) */
        const k = easeOutCubic((n - 0.48) / 0.16);
        pose.sy = lerp(0.74, 1.42, k);
        pose.sx = 1 / Math.sqrt(pose.sy);
        pose.offsetY = lerp(18, -34, k);
        pose.headBendY = k * 18;
        pose.eyeStyle = 'wide';
        pose.eyeOpenL = pose.eyeOpenR = 1.4;
        pose.pupilScale = 0.48;
        pose.pupilX = 0.45;
        pose.browLift = 1.0;
        pose.mouthStyle = 'o_shock';
        pose.mouthOpen = 1.0;
        pose.armLAngle = -0.95;
        pose.armRAngle = 0.95;
        pose.legLLift = 14 * k;
        pose.legRLift = 14 * k;
      } else {
        /* Cushion settle */
        const k = easeOutCubic((n - 0.64) / 0.36);
        pose.sy = lerp(1.42, 1.0, k);
        pose.sx = 1 / Math.sqrt(pose.sy);
        pose.offsetY = lerp(-34, 0, k);
        pose.eyeStyle = 'wide';
        pose.eyeOpenL = pose.eyeOpenR = lerp(1.38, 1.08, k);
        pose.pupilScale = lerp(0.5, 0.8, k);
        pose.pupilX = lerp(0.45, 0.25, k);
        pose.mouthStyle = 'small_o';
        pose.armLAngle = lerp(-0.95, 0, k);
        pose.armRAngle = lerp(0.95, 0, k);
      }
      break;
    }

    case 'angry': {
      const stomp = Math.abs(Math.sin(n * Math.PI * 2));
      const quiver = Math.sin(n * Math.PI * 16) * 2.2;
      pose.offsetX = quiver;
      pose.offsetY = 6 - stomp * 8;
      pose.sy = 0.92 + stomp * 0.1;
      pose.sx = 1 / pose.sy;
      pose.tilt = 0.08 + Math.sin(n * Math.PI * 2) * 0.04;
      pose.headBendX = 8;
      pose.faceY = 3;
      pose.armLAngle = 0.55 - stomp * 0.35;
      pose.armRAngle = -0.75 + stomp * 0.35;
      pose.eyeStyle = 'angry';
      pose.browAngleL = 0.95;
      pose.browAngleR = 0.95;
      pose.browLift = -0.45;
      pose.pupilScale = 0.82;
      pose.pupilX = 0.3;
      pose.mouthStyle = 'grit';
      pose.cheekAlpha = 1.0;
      pose.angerVein = 0.85 + Math.sin(n * Math.PI * 4) * 0.15;
      break;
    }

    case 'sad': {
      const sigh = Math.sin(n * Math.PI * 2);
      pose.sy = 0.91 + sigh * 0.04;
      pose.sx = 1 / pose.sy;
      pose.offsetY = 10 - sigh * 3;
      pose.headBendX = -10;
      pose.headBendY = -10;
      pose.tilt = -0.07;
      pose.armLAngle = 0.62 + sigh * 0.08;
      pose.armRAngle = -0.62 - sigh * 0.08;
      pose.faceY = 7;
      pose.eyeStyle = 'sad';
      pose.eyeOpenL = pose.eyeOpenR = 0.82 + sigh * 0.08;
      pose.browAngleL = -0.85;
      pose.browAngleR = -0.85;
      pose.browLift = 0.35;
      pose.pupilY = 0.35;
      pose.pupilScale = 1.08;
      pose.mouthStyle = 'frown';
      pose.cheekAlpha = 0.45;
      pose.tears = 0.75 + Math.sin(n * Math.PI * 4) * 0.25;
      break;
    }

    case 'scared': {
      /* Ken Harris p. 87: frightened eyes stay wide open without blinking! */
      const shiver = Math.sin(n * Math.PI * 20);
      pose.offsetX = shiver * 4.5;
      pose.offsetY = 8 + Math.abs(Math.sin(n * Math.PI * 8)) * 4;
      pose.sy = 0.92 + Math.sin(n * Math.PI * 10) * 0.04;
      pose.sx = 1 / pose.sy;
      pose.headBendX = shiver * 4;
      pose.armLAngle = 0.72 + shiver * 0.1;
      pose.armRAngle = -0.72 + shiver * 0.1;
      pose.armLReach = 0.82;
      pose.armRReach = 0.82;
      pose.eyeStyle = 'wide';
      pose.eyeOpenL = pose.eyeOpenR = 1.28;
      pose.pupilScale = 0.46;
      pose.pupilX = shiver * 0.18;
      pose.pupilY = -0.05;
      pose.browAngleL = -0.7;
      pose.browAngleR = -0.7;
      pose.browLift = 0.85;
      pose.mouthStyle = 'wobble';
      pose.cheekAlpha = 0.35;
      pose.sweatDrop = 0.9;
      break;
    }

    case 'head_turn': {
      /* Art Babbitt / Ken Harris head turn (p. 87): dip downward + blink en route */
      const turn = Math.sin(n * Math.PI * 2); /* looks right, then dips & turns left, then center */
      const vel = Math.abs(Math.cos(n * Math.PI * 2));
      pose.faceX = turn * 16;
      pose.faceY = vel * 7; /* lower head on turn */
      pose.headBendX = turn * 9;
      pose.tilt = turn * 0.09;
      pose.pupilX = clamp(turn * 0.85, -0.8, 0.8);
      /* Blink right across the midpoint of the turn */
      const blinkAmt = clamp((vel - 0.55) / 0.45, 0, 1);
      pose.eyeOpenL = pose.eyeOpenR = Math.max(0.05, 1 - blinkAmt * 1.05);
      pose.lashWhip = blinkAmt * 0.85;
      pose.mouthStyle = 'smile';
      break;
    }

    case 'attack': {
      /* Anticipation coil back -> explosive stretched lunge -> follow-through */
      if (n < 0.28) {
        const k = easeInOutQuad(n / 0.28);
        pose.offsetX = -k * 20;
        pose.offsetY = k * 14;
        pose.sy = lerp(1, 0.78, k);
        pose.sx = 1 / pose.sy;
        pose.tilt = -k * 0.22;
        pose.armLAngle = 0.6 * k;
        pose.armRAngle = 0.5 * k;
        pose.eyeStyle = 'angry';
        pose.browAngleL = pose.browAngleR = 0.9;
        pose.mouthStyle = 'grit';
      } else if (n < 0.60) {
        const k = easeOutCubic((n - 0.28) / 0.32);
        pose.offsetX = lerp(-20, 34, k);
        pose.offsetY = lerp(14, -18, k);
        pose.sx = lerp(1.25, 1.32, k);
        pose.sy = 1 / Math.sqrt(pose.sx);
        pose.tilt = lerp(-0.22, 0.28, k);
        pose.headBendX = 14 * k;
        pose.armLAngle = -0.75;
        pose.armRAngle = -0.35;
        pose.armRReach = 1.25;
        pose.eyeStyle = 'starry';
        pose.browAngleL = pose.browAngleR = 0.75;
        pose.mouthStyle = 'open_smile';
        pose.mouthOpen = 0.9;
        pose.sparkleAura = 0.9;
      } else {
        const k = easeOutCubic((n - 0.60) / 0.40);
        pose.offsetX = lerp(34, 0, k);
        pose.offsetY = lerp(-18, 0, k);
        pose.sx = lerp(1.32, 1, k);
        pose.sy = 1 / Math.sqrt(pose.sx);
        pose.tilt = lerp(0.28, 0, k);
        pose.armLAngle = lerp(-0.75, 0, k);
        pose.armRAngle = lerp(-0.35, 0, k);
        pose.eyeStyle = 'normal';
        pose.mouthStyle = 'smile';
      }
      break;
    }

    case 'attack_heart': {
      /* Heart Strike: heroic overhead wind-up -> heavy downward cleave/slam -> grounded recovery */
      if (n < 0.30) {
        const k = easeInOutQuad(n / 0.30);
        pose.sy = lerp(1, 0.82, k);
        pose.sx = 1 / pose.sy;
        pose.offsetX = -k * 16;
        pose.offsetY = k * 12;
        pose.tilt = -k * 0.24;
        pose.armRAngle = -k * 1.32; /* raise weapon HIGH overhead */
        pose.armLAngle = k * 0.55;
        pose.eyeStyle = 'angry';
        pose.browAngleL = pose.browAngleR = 0.95;
        pose.mouthStyle = 'grit';
      } else if (n < 0.62) {
        const k = easeOutCubic((n - 0.30) / 0.32);
        pose.sx = lerp(1.24, 1.18, k);
        pose.sy = 1 / Math.sqrt(pose.sx);
        pose.offsetX = lerp(-16, 36, k);
        pose.offsetY = lerp(12, -8, k);
        pose.tilt = lerp(-0.24, 0.34, k);
        pose.headBendX = 14 * k;
        pose.armRAngle = lerp(-1.32, 0.82, k); /* explosive overhead chop! */
        pose.armRReach = 1.22;
        pose.armLAngle = -0.55;
        pose.eyeStyle = 'angry';
        pose.browAngleL = pose.browAngleR = 1.0;
        pose.mouthStyle = 'open_smile';
        pose.mouthOpen = 0.95;
        pose.sparkleAura = 0.85;
      } else {
        const k = easeOutCubic((n - 0.62) / 0.38);
        pose.offsetX = lerp(36, 0, k);
        pose.offsetY = lerp(-8, 0, k);
        pose.tilt = lerp(0.34, 0, k);
        pose.armRAngle = lerp(0.82, 0, k);
        pose.armRReach = lerp(1.22, 1, k);
        pose.armLAngle = lerp(-0.55, 0, k);
        pose.eyeStyle = 'normal';
        pose.mouthStyle = 'smug';
      }
      break;
    }

    case 'attack_rhythm': {
      /* Rhythm Groove: funky double-step whip jab with counter-swinging arms & joyful grin */
      const beat = Math.sin(n * Math.PI * 4);
      const env = Math.sin(n * Math.PI);
      pose.offsetX = env * 24 + beat * 8;
      pose.offsetY = -Math.abs(beat) * 18 * env;
      pose.sy = 1 + Math.abs(beat) * 0.14 * env;
      pose.sx = 1 / pose.sy;
      pose.tilt = beat * 0.22 * env;
      pose.headBendX = -beat * 10 * env;
      /* Alternating whip jabs (Art Babbitt counter-swing!) */
      pose.armRAngle = -0.4 + Math.sin(n * Math.PI * 4) * 0.95;
      pose.armLAngle = 0.4 + Math.sin(n * Math.PI * 4 - 1.2) * 0.95;
      pose.armRReach = 1 + Math.max(0, beat) * 0.22;
      pose.armLReach = 1 + Math.max(0, -beat) * 0.22;
      pose.legLLift = Math.max(0, beat) * 12;
      pose.legRLift = Math.max(0, -beat) * 12;
      pose.eyeStyle = 'happy';
      pose.mouthStyle = 'laugh';
      pose.mouthOpen = 0.85;
      pose.sparkleAura = env * 0.85;
      break;
    }

    case 'attack_mind': {
      /* Mind Splash: telekinetic float up -> pull arms in to charge -> snap both palms forward! */
      if (n < 0.38) {
        const k = easeInOutQuad(n / 0.38);
        pose.offsetY = -k * 24;
        pose.sy = 1 + k * 0.10;
        pose.sx = 1 / pose.sy;
        pose.armLAngle = k * 0.72;
        pose.armRAngle = -k * 0.72;
        pose.armLReach = lerp(1, 0.82, k);
        pose.armRReach = lerp(1, 0.82, k);
        pose.legLLift = k * 14;
        pose.legRLift = k * 14;
        pose.eyeStyle = 'starry';
        pose.browLift = k * 0.6;
        pose.mouthStyle = 'small_o';
      } else if (n < 0.72) {
        const k = easeOutCubic((n - 0.38) / 0.34);
        pose.offsetY = -24 + Math.sin(k * Math.PI) * 4;
        pose.offsetX = k * 18;
        pose.tilt = k * 0.16;
        pose.sx = 1.12;
        pose.sy = 0.94;
        pose.armRAngle = lerp(-0.72, 0.12, k);
        pose.armLAngle = lerp(0.72, -0.35, k);
        pose.armRReach = 1.24;
        pose.armLReach = 1.12;
        pose.legLLift = 14;
        pose.legRLift = 14;
        pose.eyeStyle = 'starry';
        pose.browLift = 0.75;
        pose.mouthStyle = 'o_shock';
        pose.mouthOpen = 0.85;
        pose.sparkleAura = 1.0;
      } else {
        const k = easeOutCubic((n - 0.72) / 0.28);
        pose.offsetY = lerp(-24, 0, k);
        pose.offsetX = lerp(18, 0, k);
        pose.tilt = lerp(0.16, 0, k);
        pose.legLLift = lerp(14, 0, k);
        pose.legRLift = lerp(14, 0, k);
        pose.eyeStyle = 'normal';
        pose.mouthStyle = 'smug';
      }
      break;
    }

    case 'attack_surge': {
      /* Star Surge / Special: deep coil -> soaring superhero power-punch blast (no spin!) -> hero land */
      if (n < 0.24) {
        const k = easeInOutQuad(n / 0.24);
        pose.sy = lerp(1, 0.74, k);
        pose.sx = 1 / pose.sy;
        pose.offsetX = -k * 20;
        pose.offsetY = k * 18;
        pose.tilt = -k * 0.28;
        pose.armRAngle = 0.65 * k;
        pose.armLAngle = 0.75 * k;
        pose.eyeStyle = 'angry';
        pose.browAngleL = pose.browAngleR = 1.0;
        pose.mouthStyle = 'grit';
      } else if (n < 0.68) {
        const k = easeOutCubic((n - 0.24) / 0.44);
        pose.offsetX = lerp(-20, 40, k);
        pose.offsetY = lerp(18, -28, k);
        pose.sx = 1.26;
        pose.sy = 0.90;
        pose.tilt = 0.30;
        pose.headBendX = 16;
        pose.armRAngle = -0.18;
        pose.armRReach = 1.28;
        pose.armLAngle = -0.95;
        pose.legLLift = 16;
        pose.legRLift = 10;
        pose.eyeStyle = 'starry';
        pose.browAngleL = pose.browAngleR = 0.85;
        pose.mouthStyle = 'big_grin';
        pose.sparkleAura = 1.0;
      } else {
        const k = easeOutCubic((n - 0.68) / 0.32);
        pose.offsetX = lerp(40, 0, k);
        pose.offsetY = lerp(-28, 0, k);
        pose.sx = lerp(1.26, 1, k);
        pose.sy = lerp(0.90, 1, k);
        pose.tilt = lerp(0.30, 0, k);
        pose.eyeStyle = 'happy';
        pose.mouthStyle = 'big_grin';
        pose.sparkleAura = lerp(1, 0, k);
      }
      break;
    }

    case 'dodge': {
      /* Fast coil & lean back with arm whip */
      const arc = Math.sin(n * Math.PI);
      pose.offsetX = -arc * 30;
      pose.offsetY = -arc * 16;
      pose.tilt = -arc * 0.32;
      pose.sy = 1 + arc * 0.16;
      pose.sx = 1 / pose.sy;
      pose.headBendX = -arc * 14;
      pose.armLAngle = -arc * 0.85;
      pose.armRAngle = arc * 0.95;
      pose.eyeStyle = 'squint';
      pose.eyeOpenL = pose.eyeOpenR = 0.55;
      pose.pupilX = 0.65;
      pose.mouthStyle = 'grit';
      break;
    }

    case 'victory': {
      /* Contact-squash jump + Art Babbitt counter-swinging arm flurry (p. 291) + starry eyes */
      const jump = Math.abs(Math.sin(n * Math.PI * 2));
      const flA = n * Math.PI * 4;
      pose.offsetY = -jump * 28 + 4;
      pose.sy = 0.88 + jump * 0.24;
      pose.sx = 1 / pose.sy;
      pose.tilt = Math.sin(n * Math.PI * 2) * 0.12;
      pose.armLAngle = -0.65 + Math.sin(flA) * 0.55;
      pose.armRAngle = 0.65 + Math.sin(flA - 1.1) * 0.55; /* delayed counter-swing */
      pose.legLLift = jump * 12;
      pose.legRLift = jump * 12;
      pose.eyeStyle = 'starry';
      pose.mouthStyle = 'laugh';
      pose.mouthOpen = 0.9;
      pose.cheekAlpha = 1.0;
      pose.cheekScale = 1.2;
      pose.sparkleAura = 1.0;
      break;
    }

    case 'flex': {
      /* Trophy-style show-off flex: inhale -> POP big flexed arms & fists ->
         suave half-lidded eyes + big white grin + playful raising eyebrows! */
      if (n < 0.20) {
        const k = easeInOutQuad(n / 0.20);
        pose.sy = lerp(1, 0.90, k);
        pose.sx = 1 / pose.sy;
        pose.offsetY = k * 8;
        pose.armLAngle = k * 0.22;
        pose.armRAngle = -k * 0.22;
        pose.browLift = -0.1 * k;
        pose.mouthStyle = 'smile';
      } else if (n < 0.36) {
        /* Explosive muscle POP + eyebrows shooting up! */
        const k = easeOutCubic((n - 0.20) / 0.16);
        pose.musclePop = Math.sin(k * Math.PI * 0.72) * 1.15;
        pose.sx = lerp(1.08, 1.04, k);
        pose.sy = lerp(0.94, 1.06, k);
        pose.offsetY = lerp(8, -8, k);
        pose.armLReach = lerp(1, 0.58, k);
        pose.armRReach = lerp(1, 0.58, k);
        pose.eyeStyle = 'suave';
        pose.browLift = lerp(0.2, 1.35, k);
        pose.browAngleL = -0.22 * k;
        pose.browAngleR = -0.22 * k;
        pose.mouthStyle = 'big_grin';
        pose.sparkleAura = k;
      } else if (n < 0.82) {
        /* Proud pulsing flex hold with unmistakable double eyebrow raise! */
        const k = (n - 0.36) / 0.46;
        const pulse = Math.sin(k * Math.PI * 4);
        const browWave = Math.pow(Math.abs(Math.sin(k * Math.PI * 2)), 0.7);
        pose.musclePop = 1.0 + pulse * 0.1;
        pose.sx = 1.04 + pulse * 0.025;
        pose.sy = 1.05 - pulse * 0.02;
        pose.offsetY = -8 + pulse * 2;
        pose.tilt = Math.sin(k * Math.PI * 2) * 0.05;
        pose.armLReach = 0.58;
        pose.armRReach = 0.58;
        pose.eyeStyle = 'suave';
        pose.browLift = 0.65 + browWave * 0.95; /* eyebrows visibly pump up & down! */
        pose.browAngleL = -0.18 - browWave * 0.2;
        pose.browAngleR = -0.18 - browWave * 0.2;
        pose.pupilX = Math.sin(k * Math.PI * 2) * 0.35;
        pose.pupilY = 0.1;
        pose.mouthStyle = 'big_grin';
        pose.sparkleAura = 0.9 + pulse * 0.1;
      } else {
        /* Smooth cushion settle */
        const k = easeOutCubic((n - 0.82) / 0.18);
        pose.musclePop = lerp(1.0, 0, k);
        pose.sx = lerp(1.04, 1, k);
        pose.sy = lerp(1.05, 1, k);
        pose.offsetY = lerp(-8, 0, k);
        pose.armLReach = lerp(0.58, 1, k);
        pose.armRReach = lerp(0.58, 1, k);
        pose.eyeStyle = k < 0.5 ? 'suave' : 'normal';
        pose.browLift = lerp(0.8, 0, k);
        pose.mouthStyle = k < 0.5 ? 'big_grin' : 'smile';
        pose.sparkleAura = lerp(0.8, 0, k);
      }
      break;
    }

    case 'stance': {
      /* Tough athletic fighting stance: low grounded wide-leg bounce, forward combat lean,
         weapon arm cocked ready toward the foe, off-hand raised in guard, fierce focused eyes! */
      const bob = Math.sin(n * Math.PI * 2);
      const bob2 = Math.sin(n * Math.PI * 2 - 0.55);
      pose.sy = 0.93 + bob * 0.045;
      pose.sx = 1 / pose.sy;
      pose.offsetY = 9 - bob * 5;
      pose.offsetX = 4 + bob * 2.5;
      pose.tilt = 0.09 + bob2 * 0.03;
      pose.headBendX = 7 + bob2 * 2;
      pose.legLSpread = 10;
      pose.legRSpread = 12;
      /* Weapon arm (right) cocked up & forward; off-hand (left) braced in fighter guard */
      pose.armRAngle = -0.28 + bob2 * 0.14;
      pose.armRReach = 1.05;
      pose.armLAngle = 0.44 - bob2 * 0.12;
      pose.armLReach = 0.92;
      pose.faceX = 5;
      pose.faceY = 3 - bob * 1.5;
      pose.eyeStyle = 'angry';
      pose.browAngleL = 0.82;
      pose.browAngleR = 0.82;
      pose.browLift = -0.32;
      pose.pupilX = clamp(lookX || 0.55, -0.7, 0.75);
      pose.pupilY = clamp(lookY || -0.05, -0.5, 0.5);
      pose.pupilScale = 0.88;
      pose.mouthStyle = 'smug';
      /* Quick fierce blink near end of cycle */
      if (n > 0.88 && n < 0.96) {
        const bp = (n - 0.88) / 0.08;
        pose.eyeOpenL = pose.eyeOpenR = Math.max(0.06, 1 - Math.sin(bp * Math.PI) * 1.1);
      }
      break;
    }
  }

  return pose;
}

/* Deterministic hash for authentic 12fps hand-drawn line boil */
function roughHash(i, seed) {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

/* Sample a cubic Bezier segment into points for rough hand-inked stroking */
function sampleCubic(pts, x0, y0, cx1, cy1, cx2, cy2, x1, y1, steps = 7) {
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, mt = 1 - t;
    const x = mt * mt * mt * x0 + 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t * x1;
    const y = mt * mt * mt * y0 + 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t * y1;
    pts.push([x, y]);
  }
}

const INK = '#3d2236'; /* Warm deep plum-brown hand-drawn ink */
const INK_SKETCH = 'rgba(61, 34, 54, 0.42)';
const BODY_FILL = '#fcd0c5'; /* Soft warm peachy-pink starfish tone */

/* Draw a closed point loop with hand-drawn rough ink + sketchy double-pass */
function strokeRoughLoop(ctx, pts, seed, baseWidth = 5.2, color = INK, jitter = 1.15) {
  const n = pts.length;
  if (n < 3) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  /* Pass 1: primary hand-inked contour with subtle organic boil */
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n];
    const jx = roughHash(i * 2, seed) * jitter;
    const jy = roughHash(i * 2 + 1, seed) * jitter;
    if (i === 0) ctx.moveTo(p[0] + jx, p[1] + jy);
    else ctx.lineTo(p[0] + jx, p[1] + jy);
  }
  ctx.closePath();
  ctx.strokeStyle = color;
  ctx.lineWidth = baseWidth;
  ctx.stroke();

  /* Pass 2: sketchy overdraw pass (slight pencil/brush offset for rough charm) */
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n];
    const jx = roughHash(i * 3 + 17, seed + 5) * (jitter * 1.9);
    const jy = roughHash(i * 3 + 19, seed + 5) * (jitter * 1.9);
    if (i === 0) ctx.moveTo(p[0] + jx, p[1] + jy);
    else ctx.lineTo(p[0] + jx, p[1] + jy);
  }
  ctx.closePath();
  ctx.strokeStyle = INK_SKETCH;
  ctx.lineWidth = baseWidth * 0.38;
  ctx.stroke();
  ctx.restore();
}

function strokeRoughLine(ctx, x0, y0, x1, y1, seed, width = 3.2, color = INK, jitter = 0.9) {
  const mx = (x0 + x1) * 0.5 + roughHash(1, seed) * jitter * 1.4;
  const my = (y0 + y1) * 0.5 + roughHash(2, seed) * jitter * 1.4;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0 + roughHash(3, seed) * jitter * 0.6, y0 + roughHash(4, seed) * jitter * 0.6);
  ctx.quadraticCurveTo(mx, my, x1 + roughHash(5, seed) * jitter * 0.6, y1 + roughHash(6, seed) * jitter * 0.6);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw base-form Davy (no hat/bib/gear) onto a 2D canvas context.
 * Uses a proportional 5-pointed star geometry + hand-drawn rough ink style.
 * Centered in a W x H square canvas (reference space = 256 x 256).
 */
function drawDavyBase(ctx, pose, size = 256, opts = {}) {
  const s = size / 256;
  const boil = opts.boil !== undefined ? opts.boil : Math.floor((typeof performance !== 'undefined' ? performance.now() : 0) / 85);
  ctx.save();
  ctx.scale(s, s);

  if (opts.clear !== false) ctx.clearRect(0, 0, 256, 256);

  /* Hand-drawn comic action ticks around Davy (like the flexing trophy & bunny refs) */
  if (pose.sparkleAura > 0.05 || pose.eyeStyle === 'wide' || pose.angerVein > 0.2) {
    ctx.save();
    ctx.globalAlpha = 0.88;
    const ticks = pose.musclePop > 0.2
      ? [
          [78, 30, 62, 10], [102, 24, 96, 6], [128, 22, 128, 4], [154, 24, 160, 6], [178, 30, 194, 10],
          [44, 206, 22, 218], [212, 206, 234, 218]
        ]
      : [
          [44, 52, 30, 38], [62, 36, 54, 20],
          [212, 52, 226, 38], [194, 36, 202, 20]
        ];
    ticks.forEach(([x0, y0, x1, y1], idx) => {
      strokeRoughLine(ctx, x0, y0, x1, y1, boil + idx * 7, 3.4, INK, 1.0);
    });
    if (pose.sparkleAura > 0.2 && pose.musclePop < 0.2) {
      const pts = [[36, 72, 7], [220, 74, 8], [128, 18, 6.5]];
      for (const [sx, sy, r] of pts) {
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy - r);
        ctx.quadraticCurveTo(sx + r * 0.2, sy - r * 0.2, sx + r, sy);
        ctx.quadraticCurveTo(sx + r * 0.2, sy + r * 0.2, sx, sy + r);
        ctx.quadraticCurveTo(sx - r * 0.2, sy + r * 0.2, sx - r, sy);
        ctx.quadraticCurveTo(sx - r * 0.2, sy - r * 0.2, sx, sy - r);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* Generous inner padding (0.72x centered at 128, 146) so long star points,
     big hats/feathers, flexing arms, swords & jump stretches never clip the canvas edge! */
  ctx.translate(128, 146);
  ctx.scale(0.72, 0.72);
  ctx.translate(-128, -138);

  /* Pivot around Davy's bottom-center so squash/stretch stays grounded! */
  const pivotX = 128 + pose.offsetX;
  const pivotY = 204 + pose.offsetY;
  ctx.translate(pivotX, pivotY);
  ctx.rotate(pose.tilt);
  ctx.scale(pose.sx, pose.sy);
  ctx.translate(-128, -204);

  /* PROPORTIONAL 5-POINTED STAR GEOMETRY:
     Longer, plump star points sharing equal outer radius (R_OUT = 124)
     & equal fuller inner valleys (R_IN = 64) at exact 72-degree intervals. */
  const CX = 128, CY = 136;
  const R_OUT = 124, R_IN = 64;
  const baseAngles = [-Math.PI / 2, -Math.PI / 2 + 2 * Math.PI / 5, -Math.PI / 2 + 4 * Math.PI / 5, -Math.PI / 2 + 6 * Math.PI / 5, -Math.PI / 2 + 8 * Math.PI / 5];

  const tips = baseAngles.map((a, idx) => {
    let ang = a;
    let rad = R_OUT;
    let dx = 0, dy = 0;
    if (idx === 0) { /* Top star point */
      dx = pose.headBendX * 0.85;
      dy = -pose.headBendY * 0.7;
    } else if (idx === 1) { /* Right arm */
      ang += pose.armRAngle * 0.75;
      rad *= pose.armRReach;
    } else if (idx === 2) { /* Right leg */
      dx = pose.legRSpread;
      dy = -pose.legRLift;
    } else if (idx === 3) { /* Left leg */
      dx = -pose.legLSpread;
      dy = -pose.legLLift;
    } else if (idx === 4) { /* Left arm */
      ang += pose.armLAngle * 0.75;
      rad *= pose.armLReach;
    }
    return { x: CX + Math.cos(ang) * rad + dx, y: CY + Math.sin(ang) * rad + dy, ang };
  });

  const valleys = baseAngles.map((a, idx) => {
    const va = a + Math.PI / 5;
    const dx = (idx === 0 || idx === 4) ? pose.headBendX * 0.18 : 0;
    return { x: CX + Math.cos(va) * R_IN + dx, y: CY + Math.sin(va) * R_IN, ang: va };
  });

  /* Build smooth symmetrical plump rounded lobes around all 5 proportional points */
  const starPts = [];
  const tipTan = 25;
  const valTan = 19;
  starPts.push([tips[0].x, tips[0].y]);
  for (let i = 0; i < 5; i++) {
    const t0 = tips[i];
    const v  = valleys[i];
    const t1 = tips[(i + 1) % 5];
    const t0tx = -Math.sin(t0.ang), t0ty = Math.cos(t0.ang);
    const vtx  = -Math.sin(v.ang),  vty  = Math.cos(v.ang);
    const t1tx = -Math.sin(t1.ang), t1ty = Math.cos(t1.ang);
    const t0Scale = (i === 1 ? pose.armRReach : (i === 4 ? pose.armLReach : 1));
    const t1Idx = (i + 1) % 5;
    const t1Scale = (t1Idx === 1 ? pose.armRReach : (t1Idx === 4 ? pose.armLReach : 1));

    /* Tip i -> Valley i */
    sampleCubic(
      starPts,
      t0.x, t0.y,
      t0.x + t0tx * tipTan * t0Scale, t0.y + t0ty * tipTan * t0Scale,
      v.x - vtx * valTan,   v.y - vty * valTan,
      v.x, v.y, 7
    );
    /* Valley i -> Tip (i+1) */
    sampleCubic(
      starPts,
      v.x, v.y,
      v.x + vtx * valTan,   v.y + vty * valTan,
      t1.x - t1tx * tipTan * t1Scale, t1.y - t1ty * tipTan * t1Scale,
      t1.x, t1.y, 7
    );
  }

  const traceStarPts = () => {
    ctx.beginPath();
    ctx.moveTo(starPts[0][0], starPts[0][1]);
    for (let i = 1; i < starPts.length; i++) ctx.lineTo(starPts[i][0], starPts[i][1]);
    ctx.closePath();
  };

  const costume = opts.costume || 'base';
  /* Back-layer animated costume pieces (billowing capes behind Davy) */
  if (costume !== 'base') drawCostumeBack(ctx, costume, pose, tips, valleys, boil);

  /* Warm peachy-pink storybook base fill */
  traceStarPts();
  ctx.fillStyle = BODY_FILL;
  ctx.fill();

  /* Painterly cel-shadow, faint starfish dots & plum-brown ink hatching clipped inside body */
  ctx.save();
  traceStarPts();
  ctx.clip();

  /* Soft rosy-peach cel-shadow along bottom & right underside */
  ctx.fillStyle = 'rgba(216, 128, 124, 0.30)';
  ctx.beginPath();
  ctx.ellipse(140, 212, 114, 54, -0.1, 0, Math.PI * 2);
  ctx.fill();

  /* Faint starfish dots/freckles scattered naturally across all 5 points & torso */
  ctx.fillStyle = 'rgba(214, 130, 124, 0.34)';
  const spots = [
    [tips[0].x - 7, tips[0].y + 28, 6.5, 4.0, -0.3],
    [tips[0].x + 10, tips[0].y + 40, 4.2, 2.8, 0.25],
    [tips[0].x - 2, tips[0].y + 52, 3.2, 2.4, -0.1],
    [tips[1].x - 26, tips[1].y + 2, 5.5, 3.6, -0.35],
    [tips[1].x - 42, tips[1].y + 12, 3.5, 2.5, 0.2],
    [tips[4].x + 26, tips[4].y + 2, 5.5, 3.6, 0.35],
    [tips[4].x + 42, tips[4].y + 12, 3.5, 2.5, -0.2],
    [tips[2].x - 22, tips[2].y - 24, 6.5, 4.0, 0.35],
    [tips[2].x - 10, tips[2].y - 40, 3.8, 2.6, -0.2],
    [tips[3].x + 22, tips[3].y - 24, 6.5, 4.0, -0.35],
    [tips[3].x + 10, tips[3].y - 40, 3.8, 2.6, 0.2],
    [108, 166, 3.8, 2.6, -0.2],
    [146, 169, 4.0, 2.6, 0.15],
    [126, 176, 3.0, 2.2, 0.0]
  ];
  for (const [fx, fy, rx, ry, rot] of spots) {
    ctx.beginPath();
    ctx.ellipse(fx, fy, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  /* Hand-drawn rough plum-brown ink hatching ticks in underside creases */
  const hatches = [
    [114, 188, 119, 197], [123, 190, 127, 199], [132, 189, 136, 198],
    [176, 154, 187, 160], [174, 162, 185, 168],
    [80, 154, 69, 160], [82, 162, 71, 168]
  ];
  hatches.forEach(([x0, y0, x1, y1], idx) => {
    strokeRoughLine(ctx, x0, y0, x1, y1, boil + idx * 13, 1.8, 'rgba(61, 34, 54, 0.38)', 0.7);
  });
  ctx.restore();

  /* Hand-drawn rough plum-brown ink outline + sketchy double-pass */
  strokeRoughLoop(ctx, starPts, boil, 5.4, INK, 1.1);

  /* Trophy-style curled flexing arms with big popping biceps & fists! */
  if (pose.musclePop > 0.05) {
    const mp = pose.musclePop;
    const drawFlexArm = (side) => {
      ctx.save();
      /* Anchor at Davy's side shoulder */
      ctx.translate(128 + side * 60, 126);
      ctx.scale(side * mp, mp);

      /* Full curled arm silhouette: upper arm -> elbow -> raised forearm -> fist */
      ctx.beginPath();
      ctx.moveTo(-4, 10);
      /* Underside out to elbow */
      ctx.quadraticCurveTo(22, 26, 46, 12);
      /* Elbow outer curve up to forearm & fist */
      ctx.quadraticCurveTo(56, 2, 50, -24);
      /* Curled fist top */
      ctx.quadraticCurveTo(46, -42, 28, -42);
      ctx.quadraticCurveTo(14, -42, 14, -28);
      /* Inside of fist down to forearm inner crease */
      ctx.quadraticCurveTo(28, -22, 30, -6);
      /* Popping bicep peak back to shoulder! */
      ctx.quadraticCurveTo(24, -20, 10, -16);
      ctx.quadraticCurveTo(-2, -12, -4, -4);
      ctx.closePath();
      ctx.fillStyle = BODY_FILL;
      ctx.fill();

      /* Soft cel-shadow under bicep & forearm */
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(216, 128, 124, 0.34)';
      ctx.beginPath();
      ctx.ellipse(26, 16, 30, 14, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      /* Bold plum-brown rough ink outline of the flexed arm */
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.8;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      /* Inner bicep peak curve + white muscle gleam highlight (like trophy ref!) */
      ctx.beginPath();
      ctx.moveTo(4, -2);
      ctx.quadraticCurveTo(16, -18, 30, -4);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.8;
      ctx.stroke();

      /* White highlight glint on bicep peak */
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.ellipse(16, -10, 4.5, 2.4, -0.35, 0, Math.PI * 2);
      ctx.fill();

      /* Curled fist finger lines */
      strokeRoughLine(ctx, 20, -35, 21, -28, boil + 41, 2.4, INK, 0.3);
      strokeRoughLine(ctx, 27, -36, 27, -28, boil + 42, 2.4, INK, 0.3);
      strokeRoughLine(ctx, 34, -35, 33, -28, boil + 43, 2.4, INK, 0.3);
      ctx.restore();
    };
    drawFlexArm(1);
    drawFlexArm(-1);
  }

  /* ---- FACE GROUP (displaced along arc during head turns) ---- */
  ctx.save();
  ctx.translate(pose.faceX, pose.faceY);

  /* Subtle, smaller rosy cheeks tucked cleanly inside his face */
  ctx.save();
  ctx.globalAlpha = pose.cheekAlpha * 0.42;
  ctx.fillStyle = '#ef9a90';
  ctx.beginPath();
  ctx.ellipse(92, 136, 8.2 * pose.cheekScale, 4.8 * pose.cheekScale, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(164, 136, 8.2 * pose.cheekScale, 4.8 * pose.cheekScale, 0.08, 0, Math.PI * 2);
  ctx.fill();
  /* Faint sketchy cheek blush ticks */
  strokeRoughLine(ctx, 89, 138, 92, 134, boil + 31, 1.1, 'rgba(130, 42, 38, 0.2)', 0.3);
  strokeRoughLine(ctx, 162, 138, 165, 134, boil + 33, 1.1, 'rgba(130, 42, 38, 0.2)', 0.3);
  ctx.restore();

  /* Draw both expressive hand-drawn cartoon eyes (sitting slightly higher) */
  drawEye(ctx, 106, 119, true, pose, boil);
  drawEye(ctx, 150, 119, false, pose, boil + 7);

  /* Draw expressive hand-inked mouth */
  drawMouth(ctx, 128, 138, pose, boil);

  /* Optional sweat drop (scared) */
  if (pose.sweatDrop > 0.05) {
    ctx.save();
    ctx.globalAlpha = pose.sweatDrop;
    ctx.fillStyle = '#bae6fd';
    ctx.strokeStyle = '#231b19';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(178, 92);
    ctx.quadraticCurveTo(187, 106, 178, 113);
    ctx.quadraticCurveTo(169, 106, 178, 92);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /* Optional comic anger mark (angry) */
  if (pose.angerVein > 0.05) {
    ctx.save();
    ctx.globalAlpha = pose.angerVein;
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    const ax = 164, ay = 90;
    ctx.beginPath();
    ctx.moveTo(ax - 7, ay - 2); ctx.quadraticCurveTo(ax - 2, ay - 2, ax - 2, ay - 7);
    ctx.moveTo(ax + 7, ay - 2); ctx.quadraticCurveTo(ax + 2, ay - 2, ax + 2, ay - 7);
    ctx.moveTo(ax - 7, ay + 4); ctx.quadraticCurveTo(ax - 2, ay + 4, ax - 2, ay + 9);
    ctx.moveTo(ax + 7, ay + 4); ctx.quadraticCurveTo(ax + 2, ay + 4, ax + 2, ay + 9);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore(); /* end face group */

  /* Front-layer animated costume pieces (hats with pop-off physics, clothes, face gear, arm props) */
  if (costume !== 'base') drawCostumeFront(ctx, costume, pose, tips, valleys, boil);

  ctx.restore(); /* end body transform */
}

/* =========================================================================
   ANIMATED COSTUME LAYERS (all 10 Davy costumes with secondary follow-through)
   ========================================================================= */
function drawCostumeBack(ctx, costume, pose, tips, valleys, boil) {
  const flutter = Math.sin(boil * 0.45) * 6 - pose.offsetX * 0.35 - pose.tilt * 26;
  const lift = Math.max(0, -pose.offsetY * 0.35);

  if (costume === 'king') {
    /* Royal crimson cape with white ermine trim billowing behind Davy */
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(valleys[4].x - 8, valleys[4].y + 4);
    ctx.quadraticCurveTo(38 + flutter * 0.6, 166 - lift, 30 + flutter, 224 - lift);
    ctx.quadraticCurveTo(128 + flutter * 0.4, 240 - lift * 0.5, 226 + flutter, 224 - lift);
    ctx.quadraticCurveTo(218 + flutter * 0.6, 166 - lift, valleys[0].x + 8, valleys[0].y + 4);
    ctx.closePath();
    ctx.fillStyle = '#c81e32';
    ctx.fill();
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    /* Fluffy white ermine trim along cape hem */
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(34 + flutter, 222 - lift);
    ctx.quadraticCurveTo(128 + flutter * 0.4, 236 - lift * 0.5, 222 + flutter, 222 - lift);
    ctx.stroke();
    ctx.restore();
  } else if (costume === 'cosmos') {
    /* Starry purple constellation cape with golden trim billowing behind */
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(valleys[4].x - 10, valleys[4].y + 4);
    ctx.quadraticCurveTo(32 + flutter * 0.7, 168 - lift, 22 + flutter, 228 - lift);
    ctx.quadraticCurveTo(128 + flutter * 0.4, 244 - lift * 0.4, 234 + flutter, 228 - lift);
    ctx.quadraticCurveTo(224 + flutter * 0.7, 168 - lift, valleys[0].x + 10, valleys[0].y + 4);
    ctx.closePath();
    ctx.fillStyle = '#3b1d6a';
    ctx.fill();
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = '#facc15';
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK;
    ctx.stroke();
    /* Twinkling constellation dots */
    ctx.fillStyle = '#fef08a';
    [[54, 194], [68, 210], [198, 192], [210, 212], [186, 214]].forEach(([sx, sy]) => {
      ctx.beginPath(); ctx.arc(sx + flutter * 0.6, sy - lift * 0.6, 2.3, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }
}

function drawCostumeFront(ctx, costume, pose, tips, valleys, boil) {
  const flexHideProps = pose.musclePop > 0.35;
  /* Secondary follow-through for headwear: pops slightly up on tall stretches/takes! */
  const hatPop = Math.max(0, (pose.sy - 1.04) * 52) + (pose.eyeStyle === 'wide' ? 9 : 0);
  const hatTilt = -pose.headBendX * 0.012 - pose.tilt * 0.25;
  const lagX = -pose.headBendX * 0.35 - pose.offsetX * 0.15;
  const headX = tips[0].x;
  const headY = tips[0].y + 34 - hatPop;
  const HAT_SCALE = 1.28; /* Bigger, fuller hats that fully cover Davy's top star point */

  const drawStrap = (col = '#8b5a2b') => {
    /* Lower crossbody strap running cleanly below Davy's eyes & smile */
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(72, 138);
    ctx.quadraticCurveTo(122, 174, 184, 174);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 6.8;
    ctx.stroke();
    ctx.restore();
  };

  const drawBlueSword = (armTip, angOffset, useRightArm = true) => {
    ctx.save();
    ctx.translate(armTip.x, armTip.y);
    ctx.rotate((useRightArm ? pose.armRAngle : pose.armLAngle) * 0.85 + angOffset);
    /* Hilt */
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.roundRect(-5, -4, 10, 22, 4); ctx.fill(); ctx.stroke();
    /* Crossguard */
    ctx.beginPath(); ctx.roundRect(-16, -11, 32, 9, 4); ctx.fill(); ctx.stroke();
    /* Crystal blue blade */
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-9, -11); ctx.lineTo(-11, -56); ctx.lineTo(0, -74); ctx.lineTo(11, -56); ctx.lineTo(9, -11);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.moveTo(0, -70); ctx.lineTo(8, -55); ctx.lineTo(6, -14); ctx.lineTo(0, -14); ctx.closePath(); ctx.fill();
    ctx.restore();
  };

  switch (costume) {
    case 'baby': {
      /* Sky-blue scalloped bib */
      ctx.save();
      ctx.translate(pose.faceX * 0.35, pose.faceY * 0.35);
      ctx.fillStyle = '#93c5fd';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(92, 146);
      ctx.quadraticCurveTo(128, 162, 164, 146);
      ctx.quadraticCurveTo(170, 194, 128, 198);
      ctx.quadraticCurveTo(86, 194, 92, 146);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      /* White frill border */
      ctx.strokeStyle = '#fffaf0';
      ctx.lineWidth = 4.2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(95, 160); ctx.quadraticCurveTo(128, 200, 161, 160);
      ctx.stroke();
      ctx.setLineDash([]);
      /* Sage-green pacifier over mouth (pops slightly forward when surprised/laughing) */
      const pacPop = (pose.mouthOpen > 0.55 || pose.eyeStyle === 'wide') ? 6 : 0;
      ctx.translate(128 + pose.faceX * 0.65, 140 + pose.faceY * 0.65 + pacPop);
      ctx.fillStyle = '#94b49f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.ellipse(0, 0, 13, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 5, 6.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#b4cfb0';
      ctx.beginPath(); ctx.arc(0, -1, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      break;
    }

    case 'page': {
      drawStrap('#8b5a2b');
      /* Leather hip pouch sitting cleanly at right hip */
      ctx.save();
      ctx.translate(178, 180);
      ctx.rotate(-0.15);
      ctx.fillStyle = '#9c6644';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.8;
      ctx.beginPath(); ctx.roundRect(-16, -12, 32, 26, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b07d56';
      ctx.beginPath(); ctx.roundRect(-16, -12, 32, 13, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(0, 1, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      /* Adventure wooden stick in right arm */
      if (!flexHideProps) {
        ctx.save();
        ctx.translate(tips[1].x - 8, tips[1].y);
        ctx.rotate(0.2 + pose.armRAngle * 0.85);
        ctx.fillStyle = '#7f5539';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(-5, 18); ctx.lineTo(-4, -58); ctx.lineTo(4, -60); ctx.lineTo(5, 18);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        /* Little branch twig */
        ctx.beginPath(); ctx.moveTo(4, -36); ctx.lineTo(15, -48); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
        ctx.lineWidth = 2.6; ctx.strokeStyle = '#9c6644'; ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'squire': {
      drawStrap('#7f4f24');
      /* Belt buckle sitting cleanly on the lower strap */
      ctx.save();
      ctx.translate(114, 162);
      ctx.rotate(0.32);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3.8;
      ctx.strokeRect(-7, -5.5, 14, 11);
      ctx.restore();
      /* Forest-green pointed cap (bigger & covers top star point) */
      ctx.save();
      ctx.translate(headX, headY + 14);
      ctx.rotate(hatTilt);
      ctx.scale(HAT_SCALE, HAT_SCALE);
      ctx.fillStyle = '#2d6a4f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(-36, 14);
      ctx.quadraticCurveTo(-24, -30, 6 + lagX * 0.4, -44);
      ctx.quadraticCurveTo(32, -26, 36, 14);
      ctx.quadraticCurveTo(0, 4, -36, 14);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      /* Folded brim */
      ctx.fillStyle = '#40916c';
      ctx.beginPath(); ctx.roundRect(-38, 6, 76, 13, 7); ctx.fill(); ctx.stroke();
      ctx.restore();
      /* Steel shortsword in right arm */
      if (!flexHideProps) {
        ctx.save();
        ctx.translate(tips[1].x - 8, tips[1].y);
        ctx.rotate(0.18 + pose.armRAngle * 0.85);
        ctx.fillStyle = '#475569'; ctx.strokeStyle = INK; ctx.lineWidth = 3.6;
        ctx.beginPath(); ctx.roundRect(-4, -2, 8, 20, 3); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(-14, -9, 28, 7, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath(); ctx.moveTo(-8, -9); ctx.lineTo(-7, -50); ctx.lineTo(0, -64); ctx.lineTo(7, -50); ctx.lineTo(8, -9); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'knight': {
      /* Robin-Hood green hat + sweeping red feather (bigger & fuller) */
      ctx.save();
      ctx.translate(headX, headY + 14);
      ctx.rotate(hatTilt - 0.08);
      ctx.scale(HAT_SCALE, HAT_SCALE);
      /* Sweeping red feather behind hat */
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(8, -12);
      ctx.quadraticCurveTo(38 + lagX * 0.7, -46, 62 + lagX, -34);
      ctx.quadraticCurveTo(38 + lagX * 0.5, -16, 12, -2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      /* Green Robin Hood hat */
      ctx.fillStyle = '#2e7d32';
      ctx.beginPath();
      ctx.moveTo(-42, 16);
      ctx.quadraticCurveTo(-24, -34, 8, -36);
      ctx.quadraticCurveTo(34, -26, 44, 14);
      ctx.quadraticCurveTo(0, 2, -42, 16);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      /* Brim fold */
      ctx.fillStyle = '#43a047';
      ctx.beginPath();
      ctx.moveTo(-44, 16); ctx.quadraticCurveTo(0, -4, 44, 14);
      ctx.quadraticCurveTo(8, 22, -44, 16);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      if (!flexHideProps) drawBlueSword(tips[1], 0.25, true);
      break;
    }

    case 'mega': {
      /* Slotted green knight helmet + flowing red plume (bigger & fuller) */
      ctx.save();
      ctx.translate(headX, headY + 16);
      ctx.rotate(hatTilt);
      ctx.scale(HAT_SCALE, HAT_SCALE);
      /* Big red plume trailing behind */
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(2, -32);
      ctx.quadraticCurveTo(34 + lagX * 0.8, -56, 46 + lagX, -22);
      ctx.quadraticCurveTo(28 + lagX * 0.4, -12, 6, -18);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      /* Helmet dome */
      ctx.fillStyle = '#4caf50';
      ctx.beginPath();
      ctx.arc(0, 10, 42, Math.PI, 0);
      ctx.lineTo(44, 24); ctx.lineTo(28, 24); ctx.lineTo(24, 10);
      ctx.lineTo(-24, 10); ctx.lineTo(-28, 24); ctx.lineTo(-44, 24);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      /* Visor ridge & breathing slots */
      ctx.fillStyle = '#2e7d32';
      [-18, -8, 8, 18].forEach(vx => {
        ctx.beginPath(); ctx.roundRect(vx - 3, -12, 6, 14, 3); ctx.fill(); ctx.stroke();
      });
      ctx.restore();
      if (!flexHideProps) {
        drawBlueSword(tips[1], 0.25, true);
        /* Blue & gold Heart Shield in off-hand (screen-left) */
        ctx.save();
        ctx.translate(tips[4].x + 14, tips[4].y + 18);
        ctx.rotate(-0.15 + pose.armLAngle * 0.5);
        ctx.fillStyle = '#eab308'; ctx.strokeStyle = INK; ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.moveTo(0, -28); ctx.lineTo(26, -18); ctx.quadraticCurveTo(24, 16, 0, 32);
        ctx.quadraticCurveTo(-24, 16, -26, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.moveTo(0, -21); ctx.lineTo(19, -13); ctx.quadraticCurveTo(17, 12, 0, 24);
        ctx.quadraticCurveTo(-17, 12, -19, -13); ctx.closePath(); ctx.fill();
        /* Gold heart emblem */
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(0, 10); ctx.bezierCurveTo(-12, 2, -12, -10, 0, -4); ctx.bezierCurveTo(12, -10, 12, 2, 0, 10);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'music': {
      /* Blue ribbed beanie + red/blue headphones (bigger & fuller) */
      ctx.save();
      ctx.translate(headX, headY + 16);
      ctx.rotate(hatTilt);
      ctx.scale(HAT_SCALE, HAT_SCALE);
      ctx.fillStyle = '#2563eb'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 8, 38, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath(); ctx.roundRect(-40, 2, 80, 14, 7); ctx.fill(); ctx.stroke();
      /* Headphone band + ear cups */
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(0, 12, 43, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      ctx.fillStyle = '#ef4444'; ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.roundRect(-48, 4, 13, 24, 6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(35, 4, 13, 24, 6); ctx.fill(); ctx.stroke();
      ctx.restore();
      /* RGB Shutter Shades (slip down slightly on surprise/flex so brows show!) */
      ctx.save();
      const slip = (pose.browLift > 0.5 || pose.eyeStyle === 'wide') ? 5 : 0;
      ctx.translate(128 + pose.faceX, 120 + pose.faceY + slip);
      ctx.fillStyle = '#ef4444'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(-42, -13, 36, 24, 6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(6, -13, 36, 24, 6); ctx.fill(); ctx.stroke();
      ctx.fillRect(-7, -7, 14, 6);
      ['#22c55e', '#38bdf8', '#22c55e'].forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(-37, -7 + i * 6, 26, 3);
        ctx.fillRect(11, -7 + i * 6, 26, 3);
      });
      ctx.restore();
      /* Retro cassette player at hip */
      ctx.save();
      ctx.translate(92, 174);
      ctx.fillStyle = '#ef4444'; ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.roundRect(-20, -14, 40, 28, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.roundRect(-14, -8, 28, 16, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1e293b'; ctx.fillRect(-9, -4, 18, 8);
      ctx.restore();
      /* Red Keytar in right arm */
      if (!flexHideProps) {
        ctx.save();
        ctx.translate(tips[1].x - 10, tips[1].y + 10);
        ctx.rotate(0.45 + pose.armRAngle * 0.7);
        ctx.fillStyle = '#ef4444'; ctx.strokeStyle = INK; ctx.lineWidth = 3.6;
        ctx.beginPath(); ctx.roundRect(-14, -46, 28, 84, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(-8, -32, 14, 56);
        ctx.fillStyle = '#1e293b';
        for (let k = -28; k <= 16; k += 10) ctx.fillRect(-8, k, 9, 4);
        ctx.restore();
      }
      break;
    }

    case 'pirate': {
      /* Pirate eyepatch over left eye */
      ctx.save();
      ctx.translate(pose.faceX, pose.faceY);
      ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(86, 108); ctx.lineTo(164, 102); ctx.stroke();
      ctx.fillStyle = '#1e1b24';
      ctx.beginPath(); ctx.ellipse(106, 119, 14, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      /* Tricorne pirate hat + red feather (bigger & fuller) */
      ctx.save();
      ctx.translate(headX, headY + 14);
      ctx.rotate(hatTilt);
      ctx.scale(HAT_SCALE, HAT_SCALE);
      ctx.fillStyle = '#ef4444'; ctx.strokeStyle = INK; ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(10, -14); ctx.quadraticCurveTo(44 + lagX * 0.7, -46, 68 + lagX, -30);
      ctx.quadraticCurveTo(42 + lagX * 0.4, -14, 14, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3b2820';
      ctx.beginPath();
      ctx.moveTo(-54, 14); ctx.quadraticCurveTo(-24, -42, 0, -24);
      ctx.quadraticCurveTo(26, -42, 54, 14); ctx.quadraticCurveTo(0, 2, -54, 14);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      /* Curved silver cutlass in forward weapon hand (screen-right) */
      if (!flexHideProps) {
        ctx.save();
        ctx.translate(tips[1].x - 6, tips[1].y);
        ctx.rotate(0.22 + pose.armRAngle * 0.85);
        ctx.scale(-1, 1);
        ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = INK; ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(-4, -8); ctx.quadraticCurveTo(-18, -38, -2, -68);
        ctx.quadraticCurveTo(10, -40, 6, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#eab308'; ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.arc(0, 4, 13, Math.PI * 0.6, Math.PI * 2.1); ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'king': {
      /* Ornate golden jeweled crown (bigger & pops dramatically on takes!) */
      ctx.save();
      ctx.translate(headX, headY + 14);
      ctx.rotate(hatTilt - 0.12);
      ctx.scale(HAT_SCALE, HAT_SCALE);
      ctx.fillStyle = '#facc15'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-36, 12); ctx.lineTo(-42, -24); ctx.lineTo(-18, -8); ctx.lineTo(0, -32);
      ctx.lineTo(18, -8); ctx.lineTo(42, -24); ctx.lineTo(36, 12);
      ctx.quadraticCurveTo(0, 2, -36, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
      /* Crown jewels */
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(0, -4, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(-20, -1, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(20, -1, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      /* Golden star scepter in right arm */
      if (!flexHideProps) {
        ctx.save();
        ctx.translate(tips[1].x - 8, tips[1].y);
        ctx.rotate(0.22 + pose.armRAngle * 0.85);
        ctx.fillStyle = '#eab308'; ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.roundRect(-3.5, -48, 7, 68, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(0, -54, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(0, -54, 6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'fizzman': {
      /* Teal jacket lapels + hot-pink trailing scarf */
      ctx.save();
      ctx.fillStyle = '#14b8a6'; ctx.strokeStyle = INK; ctx.lineWidth = 3.8;
      ctx.beginPath(); ctx.moveTo(64, 134); ctx.lineTo(98, 152); ctx.lineTo(86, 186); ctx.lineTo(54, 166); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(192, 134); ctx.lineTo(158, 152); ctx.lineTo(170, 186); ctx.lineTo(202, 166); ctx.closePath(); ctx.fill(); ctx.stroke();
      /* Hot-pink scarf wrapped around neck + fluttering tail */
      const tailSway = Math.sin(boil * 0.5) * 6 + lagX * 0.5;
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.moveTo(142, 152); ctx.quadraticCurveTo(154 + tailSway, 174, 146 + tailSway, 198);
      ctx.lineTo(130 + tailSway, 194); ctx.quadraticCurveTo(136, 172, 128, 152); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(74, 134); ctx.quadraticCurveTo(128, 166, 182, 134);
      ctx.quadraticCurveTo(128, 148, 74, 134); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      /* Tilted soda can hat + bendy straw + brass goggles + teal tuft (bigger) */
      ctx.save();
      ctx.translate(headX, headY + 14);
      ctx.rotate(hatTilt - 0.14);
      ctx.scale(HAT_SCALE * 0.96, HAT_SCALE * 0.96);
      /* Soda can */
      ctx.fillStyle = '#cbd5e1'; ctx.strokeStyle = INK; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.roundRect(-24, -46, 44, 34, 6); ctx.fill(); ctx.stroke();
      /* Red-white bendy straw */
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-4, -44); ctx.lineTo(-10, -64); ctx.lineTo(-26, -60); ctx.stroke();
      /* Teal hair tuft */
      ctx.fillStyle = '#14b8a6'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-10, 4); ctx.quadraticCurveTo(-4, -18, 6, -4); ctx.quadraticCurveTo(16, -14, 12, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      /* Brass goggles */
      ctx.fillStyle = '#b45309';
      ctx.beginPath(); ctx.roundRect(-34, -14, 68, 22, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#67e8f9';
      ctx.beginPath(); ctx.arc(-16, -3, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(16, -3, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      /* Bubble wand + floating bubbles in right arm */
      if (!flexHideProps) {
        ctx.save();
        ctx.translate(tips[1].x - 4, tips[1].y);
        ctx.rotate(0.15 + pose.armRAngle * 0.8);
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, -34); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -44, 11, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(165, 243, 252, 0.55)'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(-16, -62 + Math.sin(boil * 0.4) * 4, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(14, -74 - Math.sin(boil * 0.4) * 4, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'cosmos': {
      /* Purple starry bowtie + white ruffled cravat */
      ctx.save();
      ctx.translate(128 + pose.faceX * 0.4, 158 + pose.faceY * 0.4);
      ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(-14, 24); ctx.lineTo(14, 24); ctx.lineTo(10, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6d28d9';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-22, -11); ctx.lineTo(-22, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(22, -11); ctx.lineTo(22, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      /* Starry purple top hat with glowing golden Saturn ring (bigger) */
      ctx.save();
      ctx.translate(headX, headY + 12);
      ctx.rotate(hatTilt + 0.16);
      ctx.scale(HAT_SCALE, HAT_SCALE);
      ctx.fillStyle = '#4c1d95'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, 6, 44, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-28, -42, 56, 48, 8); ctx.fill(); ctx.stroke();
      /* Golden Saturn halo ring tilted around the hat! */
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.ellipse(0, -18, 46, 11, 0.14, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fef08a';
      [[-12, -28], [10, -32], [4, -10]].forEach(([sx, sy]) => {
        ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fill();
      });
      ctx.restore();
      /* Glowing purple galaxy potion flask in forward hand (screen-right) */
      if (!flexHideProps) {
        ctx.save();
        ctx.translate(tips[1].x - 6, tips[1].y - 14);
        ctx.rotate(0.15 + pose.armRAngle * 0.7);
        ctx.fillStyle = 'rgba(219, 234, 254, 0.78)'; ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#a855f7';
        ctx.beginPath(); ctx.arc(0, 3, 12, 0, Math.PI); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#b45309';
        ctx.beginPath(); ctx.roundRect(-6, -24, 12, 9, 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      break;
    }
  }
}

function drawEye(ctx, cx, cy, isLeft, pose, boil = 0) {
  const open = isLeft ? pose.eyeOpenL : pose.eyeOpenR;
  const rx = 11.8;
  const ry = 13.5 * clamp(open, 0.06, 1.38);
  const side = isLeft ? -1 : 1;

  ctx.save();
  ctx.translate(cx, cy);

  if (pose.eyeStyle === 'happy') {
    /* Hand-inked joyful crescent ^ ^ eyes + cheeky under-eye crease */
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 5, 12, Math.PI * 1.14, Math.PI * 1.86);
    ctx.stroke();
    strokeRoughLine(ctx, side * 10, -2, side * 15, -5.5, boil + 1, 2.8, INK, 0.6);
    /* Sketchy under-eye smile crease (like the cartoon ref sheet!) */
    strokeRoughLine(ctx, -7, 10, 7, 10, boil + 2, 1.7, INK_SKETCH, 0.5);
    ctx.restore();
    return;
  }

  if (pose.eyeStyle === 'squint' || open <= 0.14) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (pose.eyeStyle === 'squint') {
      ctx.moveTo(-side * 10, -7);
      ctx.lineTo(side * 9, 0);
      ctx.lineTo(-side * 10, 7);
    } else {
      const dip = 4 + pose.lashWhip * 3;
      ctx.moveTo(-13, 0);
      ctx.quadraticCurveTo(0, dip, 13, 0);
    }
    ctx.stroke();
    strokeRoughLine(ctx, side * 11, 0, side * 16.5, -2 - pose.lashWhip * 5, boil + 3, 2.5, INK, 0.7);
    ctx.restore();
    return;
  }

  /* Expressive rough-inked cartoon eye (ivory sclera + bold pie-cut / glossy pupil) */
  const eyePts = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    eyePts.push([Math.cos(a) * rx, Math.sin(a) * ry]);
  }
  ctx.beginPath();
  ctx.moveTo(eyePts[0][0], eyePts[0][1]);
  for (let i = 1; i < eyePts.length; i++) ctx.lineTo(eyePts[i][0], eyePts[i][1]);
  ctx.closePath();
  ctx.fillStyle = '#fffaf0';
  ctx.fill();

  /* Clip pupils/lids inside the eye */
  ctx.save();
  ctx.clip();

  const px = pose.pupilX * 4.2;
  const py = pose.pupilY * 3.6;

  if (pose.eyeStyle === 'wide') {
    /* Shocked / scared constricted ink pupil */
    const pr = 6.2 * pose.pupilScale;
    ctx.fillStyle = '#1b1518';
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.arc(px + pr * 0.35, py - pr * 0.35, Math.max(1.5, pr * 0.32), 0, Math.PI * 2);
    ctx.fill();
  } else {
    /* Classic retro-indie pie-cut / glossy big pupil (inspired by Mickey/Fleischer/bunny refs) */
    const prX = 7.4 * pose.pupilScale;
    const prY = 9.2 * pose.pupilScale;
    ctx.fillStyle = '#1b1518';
    ctx.beginPath();
    ctx.ellipse(px, py, prX, prY, 0, 0, Math.PI * 2);
    ctx.fill();

    if (pose.eyeStyle === 'starry') {
      ctx.fillStyle = '#fef08a';
      const sr = 7.8;
      ctx.beginPath();
      ctx.moveTo(px, py - sr);
      ctx.quadraticCurveTo(px + 1.6, py - 1.6, px + sr, py);
      ctx.quadraticCurveTo(px + 1.6, py + 1.6, px, py + sr);
      ctx.quadraticCurveTo(px - 1.6, py + 1.6, px - sr, py);
      ctx.quadraticCurveTo(px - 1.6, py - 1.6, px, py - sr);
      ctx.fill();
    } else {
      /* Classic cartoon pie-cut notch + bright catchlight! */
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.moveTo(px + 1.5, py - 1.5);
      ctx.lineTo(px + prX * 1.15, py - prY * 0.65);
      ctx.lineTo(px + prX * 1.15, py + prY * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px - 3.6, py + 4.2, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (pose.tears > 0.05) {
      ctx.fillStyle = `rgba(186, 230, 253, ${(pose.tears * 0.82).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.72, rx * 0.88, ry * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* Upper eyelid mask for angry / sad / suave-flex expressions */
  if (pose.eyeStyle === 'angry' || pose.eyeStyle === 'sad' || pose.eyeStyle === 'suave') {
    const slope = pose.eyeStyle === 'angry' ? -side * 7.5 : (pose.eyeStyle === 'sad' ? side * 6.5 : 0);
    const lidY = pose.eyeStyle === 'suave' ? -ry * 0.08 : -ry * 0.22;
    ctx.fillStyle = BODY_FILL;
    ctx.beginPath();
    ctx.moveTo(-rx - 4, -ry - 6);
    ctx.lineTo(rx + 4, -ry - 6);
    ctx.lineTo(rx + 4, lidY + slope);
    ctx.lineTo(-rx - 4, lidY - slope);
    ctx.closePath();
    ctx.fill();
    strokeRoughLine(ctx, -rx - 2, lidY - slope, rx + 2, lidY + slope, boil + 11, 3.6, INK, 0.7);
  }
  ctx.restore(); /* end eye clip */

  /* Rough hand-inked eye outline */
  strokeRoughLoop(ctx, eyePts, boil + 4, 3.2, INK, 0.65);

  /* Expressive outer lash flick (whips with blink) */
  strokeRoughLine(ctx, side * (rx - 1), -ry * 0.45, side * (rx + 5.5), -ry * 0.68 - pose.lashWhip * 4, boil + 6, 2.8, INK, 0.6);

  /* Expressive sketchy eyebrows (plum-brown ink, clearly visible when raised!) */
  const browAmt = Math.abs(pose.browAngleL) + Math.abs(pose.browLift);
  if (browAmt > 0.15) {
    const bAng = isLeft ? pose.browAngleL : pose.browAngleR;
    const by = -ry - 7 - pose.browLift * 7.5;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-11, by - side * bAng * 5.5);
    ctx.quadraticCurveTo(0, by - 4 - Math.max(0, pose.browLift) * 3.5, 11, by + side * bAng * 5.5);
    ctx.stroke();
  }

  ctx.restore();
}

function drawMouth(ctx, cx, cy, pose) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (pose.mouthStyle) {
    case 'big_grin': {
      /* Big proud white cartoon grin (like the flexing trophy ref!) */
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.moveTo(-14, -1);
      ctx.quadraticCurveTo(0, 1.5, 14, -1);
      ctx.quadraticCurveTo(13, 14, 0, 14);
      ctx.quadraticCurveTo(-13, 14, -14, -1);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 3.2;
      ctx.stroke();
      break;
    }
    case 'open_smile':
    case 'laugh': {
      const w = pose.mouthStyle === 'laugh' ? 14 : 11.5;
      const h = (pose.mouthStyle === 'laugh' ? 14 : 11) * clamp(pose.mouthOpen, 0.4, 1.15);
      ctx.fillStyle = '#3b1520';
      ctx.beginPath();
      ctx.moveTo(-w, -1);
      ctx.quadraticCurveTo(0, 1.5, w, -1);
      ctx.quadraticCurveTo(w * 0.9, h + 3, 0, h + 3);
      ctx.quadraticCurveTo(-w * 0.9, h + 3, -w, -1);
      ctx.closePath();
      ctx.fill();
      /* Cute pink tongue */
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.ellipse(0, h * 0.72 + 1, w * 0.56, h * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.8;
      ctx.stroke();
      break;
    }

    case 'o_shock': {
      const rX = 9;
      const rY = 12.5 * clamp(pose.mouthOpen, 0.5, 1.1);
      ctx.fillStyle = '#3b1520';
      ctx.beginPath();
      ctx.ellipse(0, 5, rX, rY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.ellipse(0, 5 + rY * 0.5, rX * 0.55, rY * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.stroke();
      break;
    }

    case 'small_o': {
      ctx.fillStyle = '#3b1520';
      ctx.beginPath();
      ctx.ellipse(0, 4, 5.5, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.stroke();
      break;
    }

    case 'frown': {
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-9, 8);
      ctx.quadraticCurveTo(0, -1, 9, 8);
      ctx.stroke();
      break;
    }

    case 'wobble': {
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, 5);
      ctx.quadraticCurveTo(-5, 1, 0, 5);
      ctx.quadraticCurveTo(5, 9, 10, 5);
      ctx.stroke();
      break;
    }

    case 'grit': {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-10, 0, 20, 8, 4);
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-3.5, 0); ctx.lineTo(-3.5, 8);
      ctx.moveTo(3.5, 0);  ctx.lineTo(3.5, 8);
      ctx.stroke();
      break;
    }

    case 'smug': {
      /* Confident show-off smirk with a cocky upturned corner */
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-10, 4);
      ctx.quadraticCurveTo(1, 9, 12, -2);
      ctx.stroke();
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(10, -4);
      ctx.lineTo(13.5, -1);
      ctx.stroke();
      break;
    }

    default: {
      /* Warm cute default smile */
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-9, 1);
      ctx.quadraticCurveTo(0, 10.5, 9, 1);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

/**
 * Stateful real-time Davy controller (used by Davy Battle 3D & Davy Studio).
 * Handles automatic one-shot reaction playback (surprise, attack, dodge, head_turn)
 * and smooth return to idle or low-HP scared state.
 */
class DavyAnimator {
  constructor(size = 256, costume = 'base') {
    this.size = size;
    this.costume = DAVY_COSTUMES[costume] ? costume : 'base';
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d');
    this.anim = 'idle';
    this.t = 0;
    this.holdLeft = 0;
    this.nextAnim = null;
    this.fallbackAnim = 'idle';
    this.lookX = 0;
    this.lookY = 0;
    this.renderFrame();
  }

  setCostume(name) {
    this.costume = DAVY_COSTUMES[name] ? name : 'base';
    this.renderFrame();
  }

  play(name, { fallback = null, restart = true, hold = 0, then = null } = {}) {
    if (!DAVY_ANIMS[name]) return;
    if (fallback !== null) this.fallbackAnim = fallback;
    if (restart || this.anim !== name) {
      this.anim = name;
      this.t = 0;
      this.holdLeft = hold > 0 ? hold : 0;
      this.nextAnim = then || null;
    }
  }

  setBaseMood(name) {
    if (!DAVY_ANIMS[name]) return;
    this.fallbackAnim = name;
    if (this.holdLeft <= 0 && DAVY_ANIMS[this.anim]?.loop && this.anim !== name) {
      this.anim = name;
      this.t = 0;
    }
  }

  update(dt) {
    const spec = DAVY_ANIMS[this.anim] || DAVY_ANIMS.idle;
    this.t += dt;
    if (this.holdLeft > 0) {
      this.holdLeft -= dt;
      if (this.holdLeft <= 0) {
        this.holdLeft = 0;
        if (this.nextAnim) {
          const nxt = this.nextAnim;
          this.nextAnim = null;
          this.play(nxt.name, nxt.opts || {});
        } else {
          this.anim = this.fallbackAnim || 'idle';
          this.t = 0;
        }
      } else if (this.t >= spec.dur && spec.loop) {
        this.t %= spec.dur;
      }
    } else if (this.t >= spec.dur) {
      if (spec.loop) {
        this.t %= spec.dur;
      } else if (this.nextAnim) {
        const nxt = this.nextAnim;
        this.nextAnim = null;
        this.play(nxt.name, nxt.opts || {});
      } else {
        this.anim = this.fallbackAnim || 'idle';
        this.t = 0;
      }
    }
    this.renderFrame();
  }

  renderFrame() {
    const spec = DAVY_ANIMS[this.anim] || DAVY_ANIMS.idle;
    const p = clamp(this.t / spec.dur, 0, 1);
    const pose = evaluateDavyPose(this.anim, p, { lookX: this.lookX, lookY: this.lookY });
    drawDavyBase(this.ctx, pose, this.size, { costume: this.costume });
    return pose;
  }
}

global.DavyAnimatorKit = {
  DAVY_COSTUMES,
  DAVY_ANIMS,
  DAVY_SHEET_SPEC,
  evaluateDavyPose,
  drawDavyBase,
  DavyAnimator
};
})(typeof window !== 'undefined' ? window : globalThis);
