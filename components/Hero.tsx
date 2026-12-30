'use client';

import { useEffect, useRef } from 'react';

export default function Hero() {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      video.muted = true;
      if (mq.matches) {
        video.pause();
      } else {
        void video.play().catch(() => {});
      }
    };
    sync();
    mq.addEventListener('change', sync);
    return () => {
      mq.removeEventListener('change', sync);
      video.pause();
    };
  }, []);

  return (
    <section className="hero" aria-label="SloopHub Intro">
      <div className="hero__media">
        <img
          className="hero__img"
          src="/hero/sloophub-intro-poster.webp"
          alt="SloopHub — Made for the Sloop community"
        />
        <video
          className="hero__video"
          ref={videoRef}
          muted
          loop
          playsInline
          autoPlay
          preload="auto"
          aria-hidden="true"
          tabIndex={-1}
          disablePictureInPicture
        >
          <source src="/hero/sloophub-intro.mp4" type="video/mp4" />
        </video>
      </div>
    </section>
  );
}
