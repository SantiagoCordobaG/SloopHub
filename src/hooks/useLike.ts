import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage, songsApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function useLike(
  song: { id: number; likes: number; liked: boolean },
  onLikedChange?: (delta: number) => void,
) {
  const { user, openAuth } = useAuth();
  const { toast } = useToast();
  const [liked, setLiked] = useState(song.liked);
  const [likes, setLikes] = useState(song.likes);
  const busy = useRef(false);

  useEffect(() => {
    setLiked(song.liked);
    setLikes(song.likes);
  }, [song.id, song.liked, song.likes]);

  useEffect(() => {
    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<{ id: number; liked: boolean; likes: number }>).detail;
      if (detail && detail.id === song.id) {
        setLiked(detail.liked);
        setLikes(detail.likes);
      }
    };
    window.addEventListener('sloophub:like', onSync);
    return () => window.removeEventListener('sloophub:like', onSync);
  }, [song.id]);

  const toggle = useCallback(async () => {
    if (!user) {
      toast('Entra para dar me gusta.', 'info');
      openAuth('login');
      return;
    }
    if (busy.current) return;
    busy.current = true;
    const prevLiked = liked;
    const prevLikes = likes;
    const nextLiked = !liked;
    setLiked(nextLiked);
    setLikes(prevLikes + (nextLiked ? 1 : -1));
    try {
      const res = nextLiked ? await songsApi.like(song.id) : await songsApi.unlike(song.id);
      setLiked(res.liked);
      setLikes(res.likes);
      window.dispatchEvent(new CustomEvent('sloophub:like', { detail: { id: song.id, liked: res.liked, likes: res.likes } }));
      const delta = (res.liked ? 1 : 0) - (prevLiked ? 1 : 0);
      if (delta !== 0) onLikedChange?.(delta);
    } catch (err) {
      setLiked(prevLiked);
      setLikes(prevLikes);
      toast(errorMessage(err), 'error');
    } finally {
      busy.current = false;
    }
  }, [user, openAuth, toast, liked, likes, song.id, onLikedChange]);

  return { liked, likes, toggle };
}
