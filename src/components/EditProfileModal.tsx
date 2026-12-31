import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Save, Upload, Loader2 } from 'lucide-react';
import { useToastStore } from '../store/useToastStore';
import { useAppStore } from '../context/AppStore';
import { storage } from '../firebase';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { updateProfile } from 'firebase/auth';
import { auth } from '../firebase';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { localizeGenre } from '../lib/genreNames';
import { resolveAvatar } from '../lib/avatar';
import { GENRE_OPTIONS } from '../data/genres';
import { TASTE_LOOP_EVENTS, trackEvent } from '../lib/analytics';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ALL_GENRES: string[] = [...GENRE_OPTIONS];

export const EditProfileModal: React.FC<EditProfileModalProps> = ({ isOpen, onClose }) => {
  const { userProfile, updateUserProfile, currentUser } = useAppStore();
  const { addToast } = useToastStore();
  const { t } = useAppTranslation();
  
  const [name, setName] = useState(userProfile.name);
  const [handle, setHandle] = useState(userProfile.handle);
  const [avatarSeed, setAvatarSeed] = useState(userProfile.avatarSeed);
  const [favoriteGenres, setFavoriteGenres] = useState<string[]>(userProfile.favoriteGenres ?? []);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(panelRef, { active: isOpen, onClose });

  // Açılışta formu güncel profilden yeniden kur (bayat state ile üzerine yazma).
  useEffect(() => {
    if (!isOpen) return;
    setName(userProfile.name);
    setHandle(userProfile.handle);
    setAvatarSeed(userProfile.avatarSeed);
    setFavoriteGenres(userProfile.favoriteGenres ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const toggleGenre = (genre: string) => {
    setFavoriteGenres(prev => 
      prev.includes(genre) ? prev.filter(g => g !== genre) : [...prev, genre]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateUserProfile({ name, handle, avatarSeed, favoriteGenres });
    trackEvent(TASTE_LOOP_EVENTS.TASTE_SAVED, {
      surface: 'profile',
      count: favoriteGenres.length,
      result: 'saved',
    });
    addToast(t('profile_updated_toast'), 'success');
    onClose();
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!currentUser) {
      addToast(t('login_to_upload_photo'), 'error');
      return;
    }

    // Sunucu tarafı storage.rules ile aynı sözleşme: yalnız JPG/PNG/WebP,
    // en fazla 5 MB. Geçersiz dosya Storage'a hiç gönderilmez.
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
      addToast(t('photo_invalid_file'), 'error');
      e.target.value = '';
      return;
    }

    setIsUploading(true);
    try {
      const storageRef = ref(storage, `users/${currentUser.uid}/profile_${Date.now()}`);
      const uploadTask = await uploadBytesResumable(storageRef, file);
      const downloadURL = await getDownloadURL(uploadTask.ref);
      
      await updateProfile(currentUser, { photoURL: downloadURL });
      updateUserProfile({ avatarSeed: downloadURL });
      addToast(t('photo_uploaded_toast'), 'success');
    } catch (error: any) {
      console.error(error);
      addToast(t('photo_upload_failed'), 'error');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <React.Fragment>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[80] flex items-center justify-center p-4"
          >
            <motion.div
              ref={panelRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label={t('edit_profile_title')}
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              onClick={e => e.stopPropagation()}
              className="bg-white border-4 border-black w-full max-w-md neo-shadow-white overflow-hidden outline-none"
            >
              <div className="flex items-center justify-between p-4 border-b-4 border-black bg-black">
                <h2 className="font-black text-white uppercase tracking-widest text-lg">{t('edit_profile_title')}</h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t('close_label')}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center text-white hover:text-rose-500 transition-colors"
                >
                  <X size={24} strokeWidth={2.5} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-6">
                <div className="flex flex-col items-center gap-4">
                  <button type="button" className="relative group cursor-pointer p-0" onClick={() => fileInputRef.current?.click()} aria-label={t('edit_profile_photo_hint')}>
                    <img 
                      src={resolveAvatar(currentUser?.photoURL, avatarSeed)} 
                      alt="" 
                      className={`w-24 h-24 bg-white border-4 border-black object-cover ${!currentUser?.photoURL ? 'grayscale' : ''}`} loading="lazy" decoding="async" />
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      {isUploading ? <Loader2 size={24} className="text-white animate-spin" /> : <Upload size={24} className="text-white" />}
                    </div>
                  </button>
                  <input type="file" ref={fileInputRef} accept="image/*" className="hidden" onChange={handleImageUpload} disabled={isUploading} />
                  
                  {currentUser ? (
                    <div className="text-xs text-black/60 font-black uppercase tracking-wider text-center">{t('edit_profile_photo_hint')}</div>
                  ) : (
                    <div className="w-full">
                      <label className="block text-xs font-black text-black mb-2 uppercase tracking-widest">{t('avatar_seed_label')}</label>
                      <input
                        type="text"
                        value={avatarSeed}
                        onChange={e => setAvatarSeed(e.target.value)}
                        className="w-full bg-white border-4 border-black p-3 text-black font-bold uppercase tracking-wide focus:outline-none focus:border-rose-500 transition-colors"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-black text-black mb-2 uppercase tracking-widest">{t('display_name_label')}</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full bg-white border-4 border-black p-3 text-black font-bold uppercase tracking-wide focus:outline-none focus:border-rose-500 transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-black mb-2 uppercase tracking-widest">{t('username_label')}</label>
                  <input
                    type="text"
                    required
                    value={handle}
                    onChange={e => setHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                    className="w-full bg-white border-4 border-black p-3 text-black font-bold uppercase tracking-wide focus:outline-none focus:border-rose-500 transition-colors"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-black text-black uppercase tracking-widest">
                      {t('favorite_genres_label', { count: favoriteGenres.length })}
                    </label>
                    <span className="text-[10px] font-bold text-neutral-500 uppercase">
                      {t('favorite_genres_hint')}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ALL_GENRES.map((genre) => {
                      const isSelected = favoriteGenres.includes(genre);
                      return (
                        <button
                          key={genre}
                          type="button"
                          onClick={() => toggleGenre(genre)}
                          className={`px-3 py-1 text-xs font-black uppercase tracking-wider border-2 transition-all ${
                            isSelected
                              ? 'bg-black text-white border-black neo-shadow-white scale-105'
                              : 'bg-white text-black border-neutral-300 hover:border-black'
                          }`}
                        >
                          {isSelected ? '✓ ' : '+ '}{localizeGenre(genre)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isUploading}
                    className="w-full flex items-center justify-center gap-2 bg-black hover:bg-rose-500 disabled:bg-neutral-500 text-white p-4 border-4 border-black font-black uppercase tracking-widest transition-colors neo-shadow-white hover:shadow-none translate-x-[4px] translate-y-[4px] hover:translate-x-0 hover:translate-y-0"
                  >
                    <Save size={20} strokeWidth={2.5} /> {t('save_changes')}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        </React.Fragment>
      )}
    </AnimatePresence>
  );
};
