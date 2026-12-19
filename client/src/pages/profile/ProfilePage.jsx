import { useRef, useState } from 'react';
import { Camera, Mail, Shield, UserRound } from 'lucide-react';
import PageLayout from '../../components/layout/PageLayout';
import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import { currentUser, workspace } from '../../data/mockData';
import { useAuth } from '../../context/AuthContext';
import authService from '../../services/authService';

const MAX_AVATAR_SIZE = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export default function ProfilePage() {
  const { user, token, updateUser } = useAuth();
  const fileInputRef = useRef(null);
  const [photoError, setPhotoError] = useState('');
  const [savingPhoto, setSavingPhoto] = useState(false);
  const details = [
    { icon: UserRound, label: 'Name', value: user?.name || currentUser.name },
    { icon: Mail, label: 'Email', value: user?.email || currentUser.email },
    { icon: Shield, label: 'Role', value: currentUser.role },
  ];

  const handlePhotoChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setPhotoError('Choose a JPG, PNG, WebP, or GIF image.');
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      setPhotoError('Choose an image smaller than 2 MB.');
      return;
    }

    setPhotoError('');
    setSavingPhoto(true);
    try {
      const avatar = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            resolve(reader.result);
          } else {
            reject(new Error('Could not read the selected image.'));
          }
        };
        reader.onerror = () => reject(new Error('Could not read the selected image.'));
        reader.readAsDataURL(file);
      });
      const updatedUser = await authService.updateProfile(token, { avatar });
      updateUser(updatedUser);
    } catch (error) {
      setPhotoError(error.message || 'Could not save your profile photo.');
    } finally {
      setSavingPhoto(false);
    }
  };

  return (
    <PageLayout>
      <div className="space-y-8">
        <PageHeader
          eyebrow="Profile"
          title="Account settings"
          description="Manage your personal details and preferences."
        />

        <div className="max-w-2xl">
          <Card className="flex flex-col items-center py-10 text-center">
            <div className="group relative">
              <img
                src={user?.avatar || currentUser.imageUrl}
                alt={user?.name || currentUser.name}
                className="h-28 w-28 rounded-full object-cover ring-4 ring-neutral-100"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={savingPhoto}
                className="absolute bottom-1 right-1 flex h-8 w-8 items-center justify-center rounded-full bg-neutral-900 text-white shadow-md transition hover:bg-neutral-700"
                aria-label={savingPhoto ? 'Saving profile photo' : 'Change profile photo'}
              >
                <Camera className="h-4 w-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handlePhotoChange}
                className="hidden"
              />
            </div>
            <h2 className="mt-5 text-xl font-semibold text-neutral-900">{user?.name || currentUser.name}</h2>
            <p className="mt-1 text-sm text-neutral-500">{currentUser.role}</p>
            {savingPhoto ? <p className="mt-2 text-sm text-neutral-500">Saving photo...</p> : null}
            {photoError ? <p className="mt-2 text-sm text-rose-600">{photoError}</p> : null}
            <Badge className="mt-3 bg-neutral-100 text-neutral-600">{workspace.name} workspace</Badge>

            <div className="mt-8 w-full space-y-4 border-t border-neutral-100 pt-6">
              {details.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.label} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-neutral-500">
                      <Icon className="h-4 w-4 text-neutral-400" /> {item.label}
                    </span>
                    <span className="font-medium text-neutral-800">{item.value}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </div>
    </PageLayout>
  );
}
