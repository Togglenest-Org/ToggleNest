import { useEffect, useMemo, useState } from 'react';
import { Archive, Eye, FolderKanban, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import PageLayout from '../../components/layout/PageLayout';
import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import ArchivedBoardModal from '../../components/projects/ArchivedBoardModal';
import { useAuth } from '../../context/AuthContext';
import projectService from '../../services/projectService';

const emptyForm = { title: '', description: '' };

const ROLE_BADGE_STYLES = {
  admin: 'bg-amber-50 text-amber-800 border border-amber-200',
  owner: 'bg-neutral-900 text-white',
  lead: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  member: 'bg-neutral-100 text-neutral-600',
};

const formatDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
};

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

export default function ProjectsPage() {
  const { token, user, role: globalRole, hasRole } = useAuth();
  const [projects, setProjects] = useState([]);
  const [activeTab, setActiveTab] = useState('active');
  const [loading, setLoading] = useState(Boolean(token));
  const [saving, setSaving] = useState(false);
  const [archivingId, setArchivingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [viewingArchivedProject, setViewingArchivedProject] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const canCreateProject = hasRole('admin', 'manager');

  useEffect(() => {
    let active = true;
    const loadProjects = async () => {
      setLoading(true);
      try {
        const result = await projectService.list(token, 'all');
        if (active) setProjects(result);
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    if (token) loadProjects();
    return () => { active = false; };
  }, [token]);

  const activeProjects = useMemo(
    () => projects.filter((project) => !project.isArchived),
    [projects],
  );
  const archivedProjects = useMemo(
    () => projects.filter((project) => Boolean(project.isArchived)),
    [projects],
  );
  const visibleProjects = activeTab === 'archived' ? archivedProjects : activeProjects;

  const pageError = error || (!token ? 'Sign in to view your projects.' : '');

  const openCreateDialog = () => {
    setEditingProject(null);
    setForm(emptyForm);
    setError('');
    setDialogOpen(true);
  };

  const openEditDialog = (project) => {
    setEditingProject(project);
    setForm({ title: project.title || '', description: project.description || '' });
    setError('');
    setDialogOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const payload = { title: form.title.trim(), description: form.description.trim() };

    try {
      if (editingProject) {
        const updated = await projectService.update(editingProject._id, payload, token);
        setProjects((current) =>
          current.map((project) => (project._id === updated._id ? updated : project)),
        );
        setNotice('Project updated.');
      } else {
        const created = await projectService.create(payload, token);
        setProjects((current) => [created, ...current]);
        setActiveTab('active');
        setNotice('Project created.');
      }
      setDialogOpen(false);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (project) => {
    const nextArchived = !project.isArchived;
    if (
      nextArchived &&
      !window.confirm(
        `Archive “${project.title}”? It will become read-only and hidden from active boards until restored.`,
      )
    ) {
      return false;
    }

    setArchivingId(project._id);
    setError('');
    setNotice('');
    try {
      const updated = await projectService.setArchive(project._id, nextArchived, token);
      setProjects((current) =>
        current.map((item) => (item._id === updated._id ? updated : item)),
      );
      setNotice(
        nextArchived
          ? `Archived “${project.title}”.`
          : `Restored “${project.title}” to active projects.`,
      );
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      setArchivingId('');
    }
  };

  const handleDelete = async (project) => {
    if (!window.confirm(`Delete “${project.title}”? This cannot be undone.`)) return;
    setError('');
    setNotice('');
    try {
      await projectService.remove(project._id, token);
      setProjects((current) => current.filter((item) => item._id !== project._id));
      if (viewingArchivedProject?._id === project._id) {
        setViewingArchivedProject(null);
      }
      setNotice('Project deleted.');
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const viewingArchivedCanRestore = viewingArchivedProject
    ? ['admin', 'owner'].includes(resolveProjectRole(viewingArchivedProject, user, globalRole))
    : false;

  return (
    <PageLayout>
      <div className="space-y-8">
        <PageHeader
          eyebrow="Projects"
          title="All projects"
          description="Track active initiatives or inspect and restore archived project boards."
          actions={
            canCreateProject ? (
              <Button onClick={openCreateDialog}>
                <Plus className="mr-1.5 h-4 w-4" /> Create project
              </Button>
            ) : null
          }
        />

        <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-50 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
              activeTab === 'active'
                ? 'bg-white text-neutral-900 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Active ({activeProjects.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('archived')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
              activeTab === 'archived'
                ? 'bg-white text-neutral-900 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            Archived ({archivedProjects.length})
          </button>
        </div>

        {pageError && !dialogOpen ? (
          <p role="alert" className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {pageError}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {notice}
          </p>
        ) : null}

        {loading && token ? (
          <p className="text-sm text-neutral-500" role="status">Loading projects…</p>
        ) : visibleProjects.length === 0 ? (
          <Card className="py-12 text-center">
            {activeTab === 'archived' ? (
              <>
                <Archive className="mx-auto h-8 w-8 text-neutral-400" />
                <h2 className="mt-3 font-semibold text-neutral-900">No archived projects</h2>
                <p className="mt-1 text-sm text-neutral-500">
                  Archived boards appear here in read-only mode until restored by an owner or admin.
                </p>
              </>
            ) : (
              <>
                <FolderKanban className="mx-auto h-8 w-8 text-neutral-400" />
                <h2 className="mt-3 font-semibold text-neutral-900">No active projects yet</h2>
                <p className="mt-1 text-sm text-neutral-500">
                  {canCreateProject
                    ? 'Create a project to start organizing your work.'
                    : 'You have not been added to any active projects yet. Ask a manager or admin to invite you.'}
                </p>
                {canCreateProject ? (
                  <Button className="mt-5" onClick={openCreateDialog}>
                    <Plus className="mr-1.5 h-4 w-4" /> Create project
                  </Button>
                ) : null}
              </>
            )}
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleProjects.map((project) => {
              const effectiveRole = resolveProjectRole(project, user, globalRole);
              const isArchived = Boolean(project.isArchived);
              const canEdit = !isArchived && ['admin', 'owner', 'lead'].includes(effectiveRole);
              const canOwnerAction = ['admin', 'owner'].includes(effectiveRole);
              const isUpdatingArchive = archivingId === project._id;

              return (
                <Card
                  key={project._id}
                  className={`group flex flex-col transition duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                    isArchived ? 'border-dashed bg-neutral-50/70' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-600 transition group-hover:bg-neutral-900 group-hover:text-white">
                      {isArchived ? <Archive className="h-5 w-5" /> : <FolderKanban className="h-5 w-5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="truncate font-semibold text-neutral-900">{project.title}</h2>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {isArchived ? (
                            <span className="rounded-full border border-neutral-300 bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                              Archived
                            </span>
                          ) : null}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                              ROLE_BADGE_STYLES[effectiveRole] || ROLE_BADGE_STYLES.member
                            }`}
                          >
                            {effectiveRole}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 line-clamp-3 min-h-12 text-sm text-neutral-500">
                        {project.description || 'No description provided.'}
                      </p>
                    </div>
                  </div>

                  <p className="mt-5 text-xs text-neutral-400">
                    Owner: {project.owner?.name || user?.name || 'You'}
                    {isArchived && project.archivedAt ? (
                      <span> · Archived {formatDate(project.archivedAt)}</span>
                    ) : null}
                  </p>

                  {isArchived || canEdit || canOwnerAction ? (
                    <div className="mt-5 flex flex-wrap gap-2 border-t border-neutral-100 pt-4">
                      {isArchived ? (
                        <button
                          type="button"
                          onClick={() => setViewingArchivedProject(project)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white transition hover:bg-neutral-800"
                        >
                          <Eye className="h-3.5 w-3.5" /> View board
                        </button>
                      ) : null}

                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => openEditDialog(project)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-3 py-1.5 text-sm text-neutral-700 transition hover:bg-neutral-200"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                      ) : null}

                      {canOwnerAction ? (
                        <button
                          type="button"
                          disabled={isUpdatingArchive}
                          onClick={() => handleToggleArchive(project)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition disabled:opacity-50 ${
                            isArchived
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          {isArchived ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" />
                              {isUpdatingArchive ? 'Restoring…' : 'Restore'}
                            </>
                          ) : (
                            <>
                              <Archive className="h-3.5 w-3.5" />
                              {isUpdatingArchive ? 'Archiving…' : 'Archive'}
                            </>
                          )}
                        </button>
                      ) : null}

                      {canOwnerAction ? (
                        <button
                          type="button"
                          onClick={() => handleDelete(project)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-rose-50 px-3 py-1.5 text-sm text-rose-600 transition hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {dialogOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setDialogOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-dialog-title"
            className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl"
          >
            <h2 id="project-dialog-title" className="text-lg font-semibold text-neutral-900">
              {editingProject ? 'Edit project' : 'Create project'}
            </h2>
            <p className="mt-1 text-sm text-neutral-500">
              {editingProject
                ? 'Update the project name or description.'
                : 'Add a name and description for your project.'}
            </p>
            {error ? <p role="alert" className="mt-4 text-sm text-rose-600">{error}</p> : null}
            <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
              <label className="block text-sm font-medium text-neutral-700">
                Project name
                <input
                  autoFocus
                  required
                  maxLength={100}
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  className="mt-1.5 flex h-10 w-full rounded-md border border-neutral-200 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                />
              </label>
              <label className="block text-sm font-medium text-neutral-700">
                Description
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                  className="mt-1.5 w-full rounded-md border border-neutral-200 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : editingProject ? 'Save changes' : 'Create project'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {viewingArchivedProject ? (
        <ArchivedBoardModal
          project={viewingArchivedProject}
          token={token}
          canRestore={viewingArchivedCanRestore}
          restoring={archivingId === viewingArchivedProject._id}
          onClose={() => setViewingArchivedProject(null)}
          onRestore={async (projectToRestore) => {
            const restored = await handleToggleArchive(projectToRestore);
            if (restored) {
              setViewingArchivedProject(null);
            }
          }}
        />
      ) : null}
    </PageLayout>
  );
}