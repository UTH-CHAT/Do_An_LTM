import { useEffect, useId, useState, type FormEvent } from 'react';
import { ArrowLeft, Camera, CircleAlert, CircleCheck, IdCard, LoaderCircle, Lock, Mail } from 'lucide-react';
import {
  BIO_MAX,
  DISPLAY_NAME_MAX,
  getPublicName,
  validateBio,
  validateDisplayName,
  type AccountProfile,
  type ProfileChanges,
} from '@/services/profile';
import './profile.css';

interface ProfilePageProps {
  profile: AccountProfile;
  initials: string;
  onBack: () => void;
  onChangeAvatar: () => void;
  onSave: (changes: ProfileChanges) => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
}

type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'error'; message: string };

export function ProfilePage({ profile, initials, onBack, onChangeAvatar, onSave, onDirtyChange }: ProfilePageProps) {
  const fieldId = useId();
  const savedDisplayName = profile.displayName || profile.fullName;
  const [displayName, setDisplayName] = useState(savedDisplayName);
  const [bio, setBio] = useState(profile.bio);
  const [touched, setTouched] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ kind: 'idle' });

  const saving = saveState.kind === 'saving';
  const nameError = validateDisplayName(displayName);
  const bioError = validateBio(bio);
  const hasRawChanges = displayName !== savedDisplayName || bio !== profile.bio;
  const changed = displayName.trim() !== savedDisplayName || bio.trim() !== profile.bio;
  const canSave = changed && !nameError && !bioError && !saving;
  const publicName = getPublicName(profile);

  useEffect(() => {
    onDirtyChange(changed);
  }, [changed, onDirtyChange]);

  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  useEffect(() => {
    if (saveState.kind !== 'saved') return;
    const timer = window.setTimeout(() => setSaveState({ kind: 'idle' }), 3000);
    return () => window.clearTimeout(timer);
  }, [saveState.kind]);

  function handleCancel() {
    setDisplayName(savedDisplayName);
    setBio(profile.bio);
    setTouched(false);
    setSaveState({ kind: 'idle' });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    if (!canSave) return;
    setSaveState({ kind: 'saving' });
    const cleanName = displayName.trim();
    const cleanBio = bio.trim();
    try {
      // Tên hiển thị trùng họ và tên thì lưu rỗng, để tên theo hồ sơ trường khi trường cập nhật.
      await onSave({ displayName: cleanName === profile.fullName ? '' : cleanName, bio: cleanBio });
      setDisplayName(cleanName);
      setBio(cleanBio);
      setTouched(false);
      setSaveState({ kind: 'saved' });
    } catch (error) {
      setSaveState({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Không thể lưu thay đổi.',
      });
    }
  }

  const showNameError = Boolean(nameError) && (touched || displayName !== savedDisplayName);

  return (
    <section className="pf-scope profile-page" aria-labelledby={`${fieldId}-title`}>
      <header className="profile-header">
        <button type="button" className="profile-back" aria-label="Quay lại" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
        </button>
        <h1 id={`${fieldId}-title`}>Thông tin cá nhân</h1>
      </header>

      <div className="profile-scroll">
        <div className="profile-grid">
          <aside className="pf-card profile-summary" aria-label="Hồ sơ cá nhân">
            <div className="profile-cover" />
            <div className="profile-identity">
              <div className="profile-avatar-wrap">
                <span className="profile-avatar">
                  {profile.avatarUrl ? <img src={profile.avatarUrl} alt="Ảnh đại diện" /> : <span>{initials}</span>}
                </span>
                <button
                  type="button"
                  className="profile-avatar-cam"
                  aria-label="Cập nhật ảnh đại diện"
                  title="Cập nhật ảnh đại diện"
                  onClick={onChangeAvatar}
                >
                  <Camera aria-hidden="true" />
                </button>
              </div>
              <h2 className="profile-name">{publicName}</h2>
              <p className="profile-email">{profile.email}</p>
              <button type="button" className="pf-btn pf-btn-outline profile-change-avatar" onClick={onChangeAvatar}>
                Thay đổi ảnh đại diện
              </button>
            </div>

            <dl className="profile-facts">
              <div className="profile-fact">
                <span className="profile-fact-icon" aria-hidden="true">
                  <Mail />
                </span>
                <div>
                  <dt>Email trường</dt>
                  <dd>{profile.email}</dd>
                </div>
              </div>
              <div className="profile-fact">
                <span className="profile-fact-icon" aria-hidden="true">
                  <IdCard />
                </span>
                <div>
                  <dt>Mã số sinh viên</dt>
                  <dd className="tabular-nums">{profile.studentCode}</dd>
                </div>
              </div>
            </dl>
          </aside>

          <form className="pf-card profile-editor" onSubmit={handleSubmit} noValidate>
            <h2 className="profile-editor-title">Chỉnh sửa hồ sơ</h2>

            <div className="profile-row">
              <div className="pf-field">
                <label htmlFor={`${fieldId}-fullname`}>Họ và tên</label>
                <div className="pf-input-wrap">
                  <input
                    id={`${fieldId}-fullname`}
                    className="pf-input"
                    value={profile.fullName}
                    readOnly
                    aria-readonly="true"
                    aria-describedby={`${fieldId}-fullname-hint`}
                  />
                  <Lock className="pf-input-lock" aria-hidden="true" />
                </div>
                <p id={`${fieldId}-fullname-hint`} className="pf-hint">
                  Do nhà trường quản lý, không thể tự thay đổi.
                </p>
              </div>

              <div className="pf-field">
                <label htmlFor={`${fieldId}-display`}>Tên hiển thị</label>
                <input
                  id={`${fieldId}-display`}
                  className="pf-input"
                  value={displayName}
                  maxLength={DISPLAY_NAME_MAX + 10}
                  autoComplete="nickname"
                  disabled={saving}
                  aria-invalid={showNameError}
                  aria-describedby={`${fieldId}-display-hint`}
                  onChange={(event) => {
                    setDisplayName(event.target.value);
                    if (saveState.kind !== 'saving') setSaveState({ kind: 'idle' });
                  }}
                  onBlur={() => setTouched(true)}
                />
                <p id={`${fieldId}-display-hint`} className={showNameError ? 'pf-hint is-error' : 'pf-hint'}>
                  {showNameError ? nameError : 'Tên mọi người nhìn thấy trong UTH CHAT.'}
                </p>
              </div>
            </div>

            <div className="pf-field">
              <div className="pf-label-row">
                <label htmlFor={`${fieldId}-bio`}>Giới thiệu bản thân</label>
                <span className={bioError ? 'pf-counter is-error' : 'pf-counter'} aria-live="polite">
                  {bio.trim().length}/{BIO_MAX}
                </span>
              </div>
              <textarea
                id={`${fieldId}-bio`}
                className="pf-input pf-textarea"
                value={bio}
                placeholder="Viết vài dòng về bạn..."
                disabled={saving}
                aria-invalid={Boolean(bioError)}
                aria-describedby={bioError ? `${fieldId}-bio-error` : undefined}
                onChange={(event) => {
                  setBio(event.target.value);
                  if (saveState.kind !== 'saving') setSaveState({ kind: 'idle' });
                }}
              />
              {bioError && (
                <p id={`${fieldId}-bio-error`} className="pf-hint is-error">
                  {bioError}
                </p>
              )}
            </div>

            <div className="profile-footer">
              <div className="profile-status" aria-live="polite">
                {saveState.kind === 'saved' && (
                  <span className="is-success">
                    <CircleCheck aria-hidden="true" />
                    Đã lưu thay đổi (mô phỏng, chưa đồng bộ máy chủ).
                  </span>
                )}
                {saveState.kind === 'error' && (
                  <span className="is-error" role="alert">
                    <CircleAlert aria-hidden="true" />
                    {saveState.message}
                  </span>
                )}
              </div>
              <div className="pf-actions">
                <button
                  type="button"
                  className="pf-btn pf-btn-ghost"
                  onClick={handleCancel}
                  disabled={!hasRawChanges || saving}
                >
                  Hủy
                </button>
                <button type="submit" className="pf-btn pf-btn-primary" disabled={!canSave} aria-busy={saving}>
                  {saving && <LoaderCircle className="pf-spin" aria-hidden="true" />}
                  {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
