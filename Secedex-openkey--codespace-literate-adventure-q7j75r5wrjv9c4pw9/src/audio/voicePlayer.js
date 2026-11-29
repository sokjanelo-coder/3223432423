import { AUDIO_TRACKS, STAGES, STAGE_DURATIONS } from '../config/stages.js';
import { LOGO_PRELUDE_AUDIO_URL } from '../config/constants.js';

export function createVoicePlayer(state, sfx) {
  const logoPreludePlayer = new Audio();
  logoPreludePlayer.preload = 'auto';
  logoPreludePlayer.src = LOGO_PRELUDE_AUDIO_URL;
  logoPreludePlayer.volume = 0.92;
  try {
    logoPreludePlayer.load();
  } catch {
    // Игнорируем в средах без медиа-кодеков
  }

  const audioState = {
    muted: false,
    activeKey: 'intro',
    player: new Audio(),
    logoPreludePlayer,
    urls: {
      intro: AUDIO_TRACKS.intro.url,
      scan: AUDIO_TRACKS.scan.url,
      transfer: AUDIO_TRACKS.transfer.url,
      finale: AUDIO_TRACKS.finale.url,
    },
  };
  audioState.player.preload = 'auto';

  let pendingIntroTrackRetry = false;
  let pendingLogoPreludeRetry = false;

  function playLogoPreludeAudio() {
    pendingLogoPreludeRetry = false;
    if (audioState.muted) return;
    try {
      logoPreludePlayer.currentTime = 0;
      const p = logoPreludePlayer.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          pendingLogoPreludeRetry = true;
        });
      }
    } catch {
      pendingLogoPreludeRetry = true;
    }
  }

  function stopLogoPreludeAudio() {
    pendingLogoPreludeRetry = false;
    try {
      logoPreludePlayer.pause();
      logoPreludePlayer.currentTime = 0;
    } catch {
      // noop
    }
  }

  function playVoiceTrack(trackKey) {
    audioState.activeKey = trackKey;
    document.body.setAttribute('data-audio-track', trackKey);
    const meta = AUDIO_TRACKS[trackKey] || AUDIO_TRACKS.intro;
    const labelEl = document.getElementById('audio-active-label');
    if (labelEl) labelEl.textContent = `Активная дорожка: ${meta.label}`;
    document.querySelectorAll('.audio-slot').forEach(el => {
      el.classList.toggle('playing', el.getAttribute('data-track-slot') === trackKey);
    });

    audioState.player.pause();
    audioState.player.currentTime = 0;

    const src = audioState.urls[trackKey];
    if (src && !audioState.muted) {
      audioState.player.src = src;
      audioState.player.play().catch(() => {
        if (trackKey === 'intro') pendingIntroTrackRetry = true;
      });
    }
  }

  let logoAudioUnlocked = false;
  function retryPendingIntroAudio() {
    sfx?.unlockAudio?.();
    if (audioState.muted) return;
    if (pendingLogoPreludeRetry && (state.stage === STAGES.LOGO_PRELUDE || (state.stage === STAGES.INTRO && state.stageTimer < 1.2))) {
      pendingLogoPreludeRetry = false;
      logoAudioUnlocked = true;
      if (logoPreludePlayer.paused) {
        logoPreludePlayer.play().catch(() => {});
      }
    } else if (!logoAudioUnlocked && state.stage === STAGES.LOGO_PRELUDE && logoPreludePlayer.paused) {
      // Разблокировка медиа-элемента жестом на iOS/Safari до наступления тайминга финальных 3 секунд
      logoAudioUnlocked = true;
      const prevVol = logoPreludePlayer.volume;
      logoPreludePlayer.volume = 0;
      const p = logoPreludePlayer.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (state.stage === STAGES.LOGO_PRELUDE && state.stageTimer < STAGE_DURATIONS.logo_prelude - 3.05) {
            logoPreludePlayer.pause();
            logoPreludePlayer.currentTime = 0;
          }
          logoPreludePlayer.volume = prevVol;
        }).catch(() => {
          logoPreludePlayer.volume = prevVol;
        });
      } else {
        logoPreludePlayer.volume = prevVol;
      }
    }
    if (!pendingIntroTrackRetry) return;
    pendingIntroTrackRetry = false;
    if ((state.stage === STAGES.INTRO || state.stage === STAGES.LOGO_PRELUDE) && audioState.urls.intro && audioState.player.paused) {
      audioState.player.play().catch(() => {});
    }
  }
  window.addEventListener('pointerdown', retryPendingIntroAudio, { passive: true });
  window.addEventListener('keydown', retryPendingIntroAudio, { passive: true });

  document.querySelectorAll('[data-track-upload]').forEach(input => {
    input.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      const key = e.target.getAttribute('data-track-upload');
      if (!file || !key) return;
      if (audioState.urls[key]?.startsWith('blob:')) URL.revokeObjectURL(audioState.urls[key]);
      audioState.urls[key] = URL.createObjectURL(file);
      const nameEl = document.getElementById(`track-name-${key}`);
      if (nameEl) nameEl.textContent = file.name;
      if (audioState.activeKey === key) playVoiceTrack(key);
    });
  });

  function toggleMute() {
    audioState.muted = !audioState.muted;
    if (audioState.muted) {
      audioState.player.pause();
      logoPreludePlayer.pause();
    }
    return audioState.muted;
  }

  return {
    audioState,
    playVoiceTrack,
    playLogoPreludeAudio,
    stopLogoPreludeAudio,
    toggleMute,
  };
}
