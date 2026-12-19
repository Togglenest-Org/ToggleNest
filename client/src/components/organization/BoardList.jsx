import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Archive, Eye, FolderKanban, Plus, RotateCcw } from 'lucide-react';
import { workspace } from '../../data/mockData';
import { useAuth } from '../../context/AuthContext';
import projectService from '../../services/projectService';
import Button from '../ui/Button';
import ArchivedBoardModal from '../projects/ArchivedBoardModal';

const resolveProjectRole = (project, user, globalRole) => {
  if (!project) return 'member';
  const ownerId = project.owner?._id || project.owner;
  return (
    project.currentUserRole ||
    (globalRole === 'admin'
      ? 'admin'
      : String(ownerId) === String(user?._id)
        ? 'owner'
        : 'member')
  );
};

export default function BoardList() {
  const { token, user, role: globalRole, hasRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [projects, setProjects] = useState([]);
  const [viewMode, setViewMode] = useState('active');
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [restoringId, setRestoringId] = useState('');
  const [viewingArchivedProject, setViewingArchivedProject] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const canCreateBoard = hasRole('admin', 'manager');
  const showCreateForm = canCreateBoard && (creating || searchParams.get('create') === '1');

  useEffect(() => {
    let active = true;
    if (!token) return () => { active = false; };

    projectService.list(token, 'all')
      .then((result) => { if (active) setProjects(result); })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [token, viewMode]);

  const activeBoards = useMemo(
    () => projects.filter((project) => !project.isArchived),
    [projects],
  );
  const archivedBoards = useMemo(
    () => projects.filter((project) => Boolean(project.isArchived)),
    [projects],
  );
  const displayedBoards = viewMode === 'archived' ? archivedBoards : activeBoards;

  const closeCreateForm = () => {
    setCreating(false);
    if (searchParams.get('create')) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    if (!name.trim() || !canCreateBoard) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const project = await projectService.create(
        { title: name.trim(), description: description.trim() },
        token,
      );
      setProjects((current) => [project, ...current]);
      setName('');
      setDescription('');
      setViewMode('active');
      closeCreateForm();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (project) => {
    setRestoringId(project._id);
    setError('');
    setNotice('');
    try {
      const restored = await projectService.setArchive(project._id, false, token);
      setProjects((current) =>
        current.map((item) => (item._id === restored._id ? restored : item)),
      );
      setNotice(`Restored "${project.title}".`);
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      setRestoringId('');
    }
  };

  const viewingArchivedCanRestore = viewingArchivedProject
    ? ['admin', 'owner'].includes(resolveProjectRole(viewingArchivedProject, user, globalRole))
    : false;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex items-center text-lg font-semibold text-neutral-900">
            <FolderKanban className="mr-2 h-5 w-5 text-neutral-500" /> Your project boards
          </h2>
          <div className="inline-flex rounded-md border border-neutral-200 bg-neutral-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('active')}
              className={`rounded px-2.5 py-1 font-medium transition ${
                viewMode === 'active'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Active ({activeBoards.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('archived')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition ${
                viewMode === 'archived'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <Archive className="h-3 w-3" />
              Archived ({archivedBoards.length})
            </button>
          </div>
        </div>

        {canCreateBoard ? (
          <Button
            size="sm"
            onClick={() => {
              setError('');
              if (showCreateForm) {
                closeCreateForm();
              } else {
                setCreating(true);
              }
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" /> Create board
          </Button>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </p>
      ) : null}

      {showCreateForm ? (
        <form
          onSubmit={handleCreate}
          className="grid gap-3 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"
        >
          <label className="block text-sm font-medium text-neutral-700">
            Board name
            <input
              autoFocus
              required
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
            />
          </label>
          <label className="block text-sm font-medium text-neutral-700">
            Description
            <input
              maxLength={500}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
            />
          </label>
          <Button type="submit" disabled={saving}>{saving ? 'Creating...' : 'Create'}</Button>
          <Button type="button" variant="outline" onClick={closeCreateForm} disabled={saving}>
            Cancel
          </Button>
        </form>
      ) : null}

      {loading ? (
        <p role="status" className="text-sm text-neutral-500">Loading boards...</p>
      ) : displayedBoards.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {displayedBoards.map((project) => {
            if (project.isArchived) {
              const effectiveRole = resolveProjectRole(project, user, globalRole);
              const canRestore = ['admin', 'owner'].includes(effectiveRole);
              const isRestoring = restoringId === project._id;

              return (
                <div
                  key={project._id}
                  onClick={() => setViewingArchivedProject(project)}
                  className="flex aspect-video cursor-pointer flex-col justify-between rounded-md border border-dashed border-neutral-300 bg-neutral-100 p-4 shadow-xs transition hover:border-neutral-400 hover:bg-neutral-50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-semibold text-neutral-800">{project.title}</p>
                    <span className="shrink-0 rounded-full bg-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                      Archived
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs text-neutral-500">
                    {project.description || 'Read-only archived board'}
                  </p>
                  <div
                    onClick={(event) => event.stopPropagation()}
                    className="flex items-center justify-between gap-2 pt-2"
                  >
                    <span className="text-[11px] capitalize text-neutral-500">
                      {effectiveRole}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewingArchivedProject(project)}
                        className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100"
                      >
                        <Eye className="h-3 w-3" />
                        View
                      </button>
                      {canRestore ? (
                        <button
                          type="button"
                          disabled={isRestoring}
                          onClick={() => handleRestore(project)}
                          className="inline-flex items-center gap-1 rounded-md bg-neutral-900 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          {isRestoring ? 'Restoring...' : 'Restore'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <Link
                key={project._id}
                to={`/kanban?projectId=${encodeURIComponent(project._id)}`}
                style={{ backgroundImage: `url(${workspace.imageUrl})` }}
                className="group relative flex aspect-video flex-col justify-between overflow-hidden rounded-md bg-neutral-700 bg-cover bg-center p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg"
              >
                <span aria-hidden className="absolute inset-0 bg-black/40 transition group-hover:bg-black/55" />
                <div className="relative flex items-start justify-between gap-2">
                  <p className="truncate font-semibold text-white drop-shadow">{project.title}</p>
                  {project.currentUserRole ? (
                    <span className="shrink-0 rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-medium capitalize text-white/95 backdrop-blur-xs">
                      {project.currentUserRole}
                    </span>
                  ) : null}
                </div>
                <p className="relative line-clamp-2 text-xs text-white/80">
                  {project.description || 'Open board'}
                </p>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 py-14 text-center">
          {viewMode === 'archived' ? (
            <>
              <Archive className="mx-auto h-8 w-8 text-neutral-300" />
              <p className="mt-3 text-sm font-medium text-neutral-700">No archived boards</p>
              <p className="mt-1 text-xs text-neutral-500">
                Archived boards appear here in read-only mode until restored by an owner or admin.
              </p>
            </>
          ) : (
            <>
              <FolderKanban className="mx-auto h-8 w-8 text-neutral-300" />
              <p className="mt-3 text-sm font-medium text-neutral-700">No boards yet</p>
              <p className="mt-1 text-xs text-neutral-500">
                {canCreateBoard
                  ? 'Create a board to start organizing your projects.'
                  : 'You will see boards here once a project manager or admin adds you to a project.'}
              </p>
            </>
          )}
        </div>
      )}

      {viewingArchivedProject ? (
        <ArchivedBoardModal
          project={viewingArchivedProject}
          token={token}
          canRestore={viewingArchivedCanRestore}
          restoring={restoringId === viewingArchivedProject._id}
          onClose={() => setViewingArchivedProject(null)}
          onRestore={async (projectToRestore) => {
            const restored = await handleRestore(projectToRestore);
            if (restored) {
              setViewingArchivedProject(null);
            }
          }}
        />
      ) : null}
    </div>
  );
}