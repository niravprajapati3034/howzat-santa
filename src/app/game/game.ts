import { AfterViewInit, Component, ElementRef, signal, viewChild } from '@angular/core';

@Component({
  selector: 'app-game',
  imports: [],
  templateUrl: './game.html',
  styleUrl: './game.css',
})
export class Game implements AfterViewInit {
  // ================= GAME STATE =================

  // Reference to <canvas #canvas> in the template (signal-based viewChild)
  canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  // The 2D drawing context ("pencil") used to draw on the canvas
  private ctx!: CanvasRenderingContext2D;

  private ballY = 120; // Vertical position of the ball
  private ballSpeed = 5; // Vertical speed per update (+ = down, - = up)
  private ballX = 200; // Horizontal position of the ball (200 = middle of the pitch)
  private ballDX = 0; // Sideways speed per update (- = left, + = right)
  private score = 0; // Total runs
  private message = ''; // Feedback text (FOUR!, BOWLED!, ...)
  private ballHit = false; // Has the player already swung at this ball?
  private wickets = 0; // Number of times OUT
  private gameOver = false; // True after 3 wickets
  private shake = 0; // Updates of screen shake remaining
  private started = false; // Has the player tapped "Tap to Start"?
  private outPause = 0; // Updates to pause after an OUT (taps ignored)
  private waitingForTap = false; // After an OUT: wait for a tap before the next ball
  private swingTimer = 0; // Updates left in the bat-swing animation

  // Fixed timestep: keeps game speed the same on 60Hz and 120Hz screens
  private lastTime = 0; // Timestamp of the previous frame
  private accumulator = 0; // Time not yet processed by update()
  private readonly STEP = 1000 / 60; // One update every ~16.67ms (60 per second)

  private best = 0; // Best score saved in this browser
  private newBest = false; // Did this game beat the best score?
  private audio?: AudioContext; // Created on the first click (browsers require a user action)

  // Signals: used by the HTML template. Angular is zoneless, so it only
  // re-renders the template when a signal changes.
  showShare = signal(false); // Show the share button?
  shareLabel = signal('Share your score 📤'); // Share button text

  // ================= SETUP =================

  // Runs once the view is ready: grab the context, load the best score, start the loop
  ngAfterViewInit() {
    this.ctx = this.canvas().nativeElement.getContext('2d')!;
    this.ctx.scale(2, 2); // Canvas is 800x1200 for sharpness; draw using 400x600 coordinates

    // Load the saved best score (try/catch: storage can be blocked in private mode)
    try {
      this.best = Number(localStorage.getItem('howzat-best')) || 0;
    } catch {}

    requestAnimationFrame(this.loop); // The browser passes the timestamp to loop()
  }

  // ================= GAME LOOP =================

  // update() runs exactly 60 times per second on any screen,
  // while draw() runs as often as the screen refreshes.
  // Arrow function keeps "this" bound to the Game class.
  private loop = (time: number) => {
    if (this.lastTime) {
      this.accumulator += time - this.lastTime;
    }
    this.lastTime = time;

    // Cap it, so switching tabs and coming back doesn't fast-forward the game
    this.accumulator = Math.min(this.accumulator, 250);

    // Run as many fixed updates as the elapsed time requires
    while (this.accumulator >= this.STEP) {
      this.update();
      this.accumulator -= this.STEP;
    }

    this.draw();
    requestAnimationFrame(this.loop);
  };

  // Updates game state (called 60 times per second)
  update() {
    // Nothing moves before the start, after game over, or while waiting for a tap after an OUT
    if (!this.started || this.gameOver || this.waitingForTap) return;

    if (this.shake > 0) this.shake--; // Gradually stop the shake
    if (this.swingTimer > 0) this.swingTimer--; // Bat swings back

    // During the OUT pause: count down, then decide what happens next
    if (this.outPause > 0) {
      this.outPause--;
      if (this.outPause === 0) {
        if (this.wickets >= 3) {
          this.gameOver = true;
          this.checkBest(); // Save if it's a new best score
          this.showShare.set(true); // Show the share button
        } else {
          this.waitingForTap = true; // Pause is over: now wait for the player
        }
      }
      return; // Ball stays still during the pause
    }

    this.ballY += this.ballSpeed; // Move up/down
    this.ballX += this.ballDX; // Move sideways

    if (this.ballY > 600) {
      // Ball went past the bat = missed = OUT
      this.out(this.pick(['BOWLED! 🎯', 'Timber! 🌲', 'Santa got ya! 🎅', 'Too slow, mate!']));
    } else if (this.ballY < 0 || this.ballX < 0 || this.ballX > 400) {
      // A hit ball left the screen (top or sides) = next ball
      this.newBall();
    }
  }

  // ================= PLAYER INPUT =================

  // Called on every canvas tap (pointerdown)
  swing() {
    // First tap starts the game (no swing)
    if (!this.started) {
      this.started = true;
      return;
    }

    // Tap on the game over screen = new game
    if (this.gameOver) {
      this.restart();
      return;
    }

    // After an OUT: this tap brings the next ball (no swing)
    if (this.waitingForTap) {
      this.waitingForTap = false;
      this.newBall();
      return;
    }

    if (this.ballHit) return; // Already swung at this ball (or OUT pause)
    // 👈 "if (this.swingTimer > 0) return;" vali line ahi hati, te kadhi nakhi

    // Sweet spot is just above the crease, where the ball "reaches the bat" visually.
    // pointerdown is instant, and players naturally tap slightly early.
    const SWEET_SPOT = 525;
    const distance = Math.abs(this.ballY - SWEET_SPOT);

    // Ball still above the hit zone: practice swing, no penalty, can swing again right away
    if (this.ballY < SWEET_SPOT - 60) {
      this.swingTimer = 10; // 👈 20 hatu, have 10: just the animation, doesn't block the next tap
      this.playSound('miss');
      return;
    }

    this.swingTimer = 10; // Real swing (~0.15s)

    if (distance < 18) {
      // Perfect timing, but a 20% chance it goes over the fence = OUT (Aussie rule)
      if (Math.random() < 0.2) {
        this.out("Into Gary's pool! 😂");
        return;
      }
      this.addRuns(
        4,
        this.pick(['FOUR! 🔥', 'Cracking shot, mate!', "Santa's not happy 🎅", 'Smashed it! 🏏']),
      );
    } else if (distance < 35) {
      this.addRuns(2, 'Two runs!');
    } else if (distance < 60) {
      this.addRuns(1, 'Quick single');
    } else {
      // Ball already past the bat: too late, no second try on this ball
      this.message = this.pick(['Swing and a miss!', 'Yeah nah 😅', 'Too late, mate!']);
      this.ballHit = true;
      this.playSound('miss');
    }
  }

  // Adds runs, shows a message, and sends the ball back up (and sideways)
  addRuns(runs: number, text: string) {
    this.score += runs;
    this.message = text;
    this.ballHit = true;
    this.ballSpeed = -8; // Negative = ball travels up

    // Send the ball sideways: random side, harder for a FOUR
    const side = Math.random() < 0.5 ? -1 : 1;
    this.ballDX = side * (runs === 4 ? 7 : runs * 1.5);

    if (runs === 4) this.shake = 15; // Shake the screen on a FOUR (~0.25s)
    this.playSound(runs === 4 ? 'four' : 'hit');
  }

  // ================= BALL, OUT, RESTART =================

  // Starts a new ball from Santa, straight down the middle
  newBall() {
    this.ballY = 120;
    this.ballX = 200; // Back to the middle
    this.ballDX = 0; // Straight down again
    // Speed increases with score (+1 per 10 runs), capped at 10
    this.ballSpeed = Math.min(5 + this.score / 10, 10);
    this.ballHit = false;
  }

  // Wicket lost: pause ~1 second (taps ignored), then wait for a tap or game over
  out(text: string) {
    this.wickets++;
    this.message = text;
    this.ballSpeed = 0; // Freeze the ball
    this.ballDX = 0; // Freeze sideways movement too
    this.ballHit = true; // Block swings during the pause
    this.outPause = 60; // 60 updates = 1 second
    this.shake = 20; // Shake on OUT too
    this.playSound('out');
  }

  // Resets everything for a new game
  restart() {
    this.score = 0;
    this.wickets = 0;
    this.message = '';
    this.gameOver = false;
    this.newBest = false;
    this.waitingForTap = false;
    this.showShare.set(false);
    this.shareLabel.set('Share your score 📤');
    this.newBall(); // Score is 0, so speed resets to 5
  }

  // Returns a random item from a list
  pick(list: string[]) {
    return list[Math.floor(Math.random() * list.length)];
  }

  // ================= BEST SCORE =================

  // Called at game over: save the score if it's a new best
  checkBest() {
    if (this.score > this.best) {
      this.best = this.score;
      this.newBest = true;
      try {
        localStorage.setItem('howzat-best', String(this.best));
      } catch {}
    }
  }

  // ================= SOUND =================

  // iPhone only allows audio to start on a "click", not on pointerdown,
  // so audio is unlocked here, separately from batting
  unlockAudio() {
    if (!this.audio) {
      this.audio = new AudioContext();
    } else if (this.audio.state === 'suspended') {
      this.audio.resume(); // iOS can pause audio when the app goes to the background
    }
  }

  // Plays one short tone. freq = pitch (Hz), duration in seconds
  private beep(freq: number, duration: number, type: OscillatorType = 'sine') {
    if (!this.audio) return;
    const now = this.audio.currentTime;
    const osc = this.audio.createOscillator(); // Makes the tone
    const gain = this.audio.createGain(); // Controls the volume
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.2, now); // Start at 20% volume
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration); // Fade out
    osc.connect(gain).connect(this.audio.destination); // Tone -> volume -> speakers
    osc.start(now);
    osc.stop(now + duration);
  }

  // Game sound effects built from tones
  private playSound(kind: 'hit' | 'four' | 'out' | 'miss') {
    switch (kind) {
      case 'hit': // Short "tock" of bat on ball
        this.beep(180, 0.08, 'square');
        break;
      case 'four': // Tock + rising "ta-da-daa" (notes C, E, G)
        this.beep(180, 0.08, 'square');
        [523, 659, 784].forEach((f, i) => setTimeout(() => this.beep(f, 0.15), 100 + i * 100));
        break;
      case 'out': // Sad falling "wah-wah"
        this.beep(330, 0.25, 'sawtooth');
        setTimeout(() => this.beep(220, 0.4, 'sawtooth'), 250);
        break;
      case 'miss': // Soft whoosh
        this.beep(120, 0.1, 'triangle');
        break;
    }
  }

  // ================= SHARING =================

  // Mobile: opens the native share menu. Desktop: copies text to clipboard.
  async share() {
    const text = `I smashed ${this.score} off Santa's bowling 🎅🏏 Can you beat me?`;
    const url = window.location.href;

    try {
      if (navigator.share) {
        await navigator.share({ title: 'Howzat, Santa!', text, url });
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        this.shareLabel.set('Copied! ✅');
      }
    } catch {
      // User closed the share menu: nothing to do
    }
  }

  // ================= DRAWING =================

  // Redraws the whole screen every frame
  draw() {
    const ctx = this.ctx;

    // Save the current state so the shake can be undone later
    ctx.save();
    if (this.shake > 0) {
      // Offset everything by up to 5px in a random direction = shake
      ctx.translate(Math.random() * 10 - 5, Math.random() * 10 - 5);
    }

    // Grass: slightly larger than the canvas so no white edge shows while shaking.
    // It also covers the previous frame (otherwise the ball leaves a trail).
    ctx.fillStyle = '#4caf50';
    ctx.fillRect(-10, -10, 420, 620);

    // Pitch
    ctx.fillStyle = '#d7b98e';
    ctx.fillRect(170, 100, 60, 450);

    // Batting crease: white line showing where to hit the ball
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(155, 540);
    ctx.lineTo(245, 540);
    ctx.stroke();

    // Santa (bowler)
    ctx.font = '40px serif';
    ctx.fillText('🎅', 180, 110);

    // Bat: drawn by hand (the 🏏 emoji on iPhone includes a red ball that looks like the game ball)
    ctx.save();
    ctx.translate(222, 556); // Pivot point: the batter's hands
    ctx.rotate(this.swingTimer > 0 ? -1.4 : -0.4); // Swing the bat when tapped
    ctx.fillStyle = '#212121'; // Handle: dark grip
    ctx.fillRect(-3, -70, 6, 22);
    ctx.fillStyle = '#a0522d'; // Blade: darker wood, stands out on the pitch
    ctx.fillRect(-9, -50, 18, 54);
    ctx.strokeStyle = '#3e2723'; // Dark outline around the blade
    ctx.lineWidth = 2;
    ctx.strokeRect(-9, -50, 18, 54);
    ctx.restore();

    // Ball: arc(x, y, radius, startAngle, endAngle) = full circle
    ctx.beginPath();
    ctx.arc(this.ballX, this.ballY, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#c62828';
    ctx.fill();

    // End shake: everything below (score, overlays) stays still
    ctx.restore();

    // Score and wickets
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(`Runs: ${this.score}`, 15, 35);
    ctx.fillText(`Wickets: ${this.wickets}/3`, 250, 35);

    // Latest feedback message
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(this.message, 15, 65);

    // OUT overlay: shown during the pause and while waiting for the next-ball tap
    if (this.outPause > 0 || this.waitingForTap) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(0, 0, 400, 600);
      ctx.textAlign = 'center';
      ctx.font = '64px serif';
      ctx.fillText('☝️', 200, 250); // Emoji on its own line (iPhone measures emoji width wrongly)
      ctx.fillStyle = '#ff5252';
      ctx.font = 'bold 72px sans-serif';
      ctx.fillText('OUT!', 200, 330);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(this.message, 200, 380);
      if (this.waitingForTap) {
        ctx.fillText('Tap for next ball', 200, 450);
      }
      ctx.textAlign = 'left';
    }

    // Game over overlay: dark background, final score, best score
    if (this.gameOver) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillRect(0, 0, 400, 600);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 36px sans-serif';
      ctx.fillText('GAME OVER', 200, 260);
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(`You scored ${this.score} 🏏`, 200, 310);
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(this.newBest ? '🏆 New best!' : `Best: ${this.best}`, 200, 350);
      ctx.font = '18px sans-serif';
      ctx.fillText('Tap to play again', 200, 400);
      ctx.textAlign = 'left'; // Reset, or the score text shifts next frame
    }

    // Tiny version label (bump it on every deploy to check phones aren't showing a cached build)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = '11px sans-serif';
    ctx.fillText('v1.5', 360, 592);

    // Start overlay: title and rules before the first tap
    if (!this.started) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(0, 0, 400, 600);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('🎄 Howzat, Santa! 🎄', 200, 230);
      ctx.font = '18px sans-serif';
      ctx.fillText('Tap when the ball reaches your bat', 200, 280);
      ctx.fillText("Hit it over the fence? You're OUT! 😂", 200, 310);
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('Tap to Start', 200, 380);
      ctx.textAlign = 'left';
    }
  }
}
