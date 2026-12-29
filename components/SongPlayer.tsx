'use client';

import type { SongSummary } from '@/lib/types';
import { usePlayer } from '@/context/PlayerContext';
import { formatTime } from '@/lib/format';
import { Icon } from './ui';

export default function SongPlayer({ song, queue }: { song: SongSummary; queue: SongSummary[] }) {
  const { current, playing, time, duration, volume, muted, playSong, seek, setVolume, toggleMute } = usePlayer();
  const isCurrent = current?.id === song.id;
  const isPlaying = isCurrent && playing;
  const dur = isCurrent && duration ? duration : song.durationSec;
  const curTime = isCurrent ? time : 0;

  return (
    <>
      <div className="song-player">
        <button
          type="button"
          className={`playbtn playbtn--lg ${isCurrent ? 'is-current' : ''}`}
          disabled={!song.hasAudio}
          onClick={() => playSong(song, queue)}
          aria-label={isPlaying ? `Pausar ${song.title}` : `Reproducir ${song.title}`}
          aria-pressed={isPlaying}
          aria-describedby={!song.hasAudio ? 'song-no-audio' : undefined}
        >
          <Icon name={isPlaying ? 'pause_fill' : 'play_fill'} size={26} />
        </button>
        <div className="song-player__main">
          <div className="song-player__times">
            <span>{formatTime(curTime)}</span> / <span>{formatTime(dur)}</span>
          </div>
          <input
            type="range"
            className="range range--progress"
            min={0}
            max={Math.max(dur, 0.1)}
            step={0.1}
            value={Math.min(curTime, dur || 0)}
            disabled={!song.hasAudio || !isCurrent}
            onChange={(e) => {
              if (!isCurrent) return;
              seek(Number(e.target.value));
            }}
            aria-label="Progreso de reproducción"
            aria-valuetext={`${formatTime(curTime)} de ${formatTime(dur)}`}
          />
        </div>
        <div className="song-player__vol">
          <button
            type="button"
            className="icon-btn"
            onClick={toggleMute}
            aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            aria-pressed={muted}
          >
            <Icon name={muted ? 'speaker_mute' : 'speaker_wave_2'} size={20} />
          </button>
          <input
            type="range"
            className="range range--volume"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Volumen"
          />
        </div>
      </div>
      {!song.hasAudio && (
        <p id="song-no-audio" className="song-noaudio">
          <Icon name="info" size={14} /> Esta canción no tiene vista previa de audio; puedes descargar el archivo
          .sloopsong.
        </p>
      )}
    </>
  );
}
