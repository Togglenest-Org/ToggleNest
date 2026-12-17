import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import PageLayout from '../../components/layout/PageLayout';
import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import projectService from '../../services/projectService';

const PROJECT_ROLE_LABELS = {
  owner: 'Owner',
  lead: 'Lead',
  member: 'Member',
};

const PROJECT_ROLE_STYLES = {
  owner: 'bg-neutral-900 text-white',
  lead: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  member: 'bg-neutral-100 text-neutral-600',
};

export default function TeamsPage() {
  const { token, user, role: globalRole, hasRole } = useAuth();
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [loading, setLoading] = useState(Boolean(token));
  const [saving, setSaving] = useState(false);
  const [updatingMemberId, setUpdatingMemberId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    if (!token) return () => { active = false; };

    const loadProjects = async () => {
      setLoading(true);
      try {
        const loadedProjects = await projectService.list(token);
        if (active) {
          setProjects(loadedProjects);
          setSelectedProjectId((currentId) => currentId || loadedProjects[0]?._id || '');
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadProjects();
    return () => { active = false; };
  }, [token]);

  const selectedProject = projects.find((project) => project._id === selectedProjectId);
  const isOwner = String(selectedProject?.owner?._id || selectedProject?.owner) === String(user?._id);
  const currentProjectRole =
    selectedProject?.currentUserRole ||
    (globalRole === 'admin' ? 'admin' : isOwner ? 'owner' : 'member');

  const canInvite = ['admin', 'owner', 'lead'].includes(currentProjectRole);
  const canManageRoles = ['admin', 'owner'].includes(currentProjectRole);
  const canCreateProject = hasRole('admin', 'manager');
  const members = selectedProject?.members || [];

  const handleSelectProject = (projectId) => {
    setSelectedProjectId(projectId);
    setError('');
    setNotice('');
  };

  const handleAddMember = async (event) => {
    event.preventDefault();
    if (!selectedProject) return;

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updatedProject = await projectService.addMember(
        selectedProject._id,
        email,
        token,
        canManageRoles ? inviteRole : 'member',
      );
      setProjects((currentProjects) =>
        currentProjects.map((project) =>
          project._id === updatedProject._id ? updatedProject : project,
        ),
      );
      setEmail('');
      setInviteRole('member');
      setNotice('Team member added.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (memberId, newRole) => {
    if (!selectedProject) return;

    setUpdatingMemberId(String(memberId));
    setError('');
    setNotice('');
    try {
      const updatedProject = await projectService.updateMemberRole(
        selectedProject._id,
        memberId,
        newRole,
        token,
      );
      setProjects((currentProjects) =>
        currentProjects.map((project) =>
          project._id === updatedProject._id ? updatedProject : project,
        ),
      );
      setNotice(`Member role updated to ${PROJECT_ROLE_LABELS[newRole] || newRole}.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUpdatingMemberId('');
    }
  };

  return (
    <PageLayout>
      <div className="space-y-8">
        <PageHeader
          eyebrow="Workspace"
          title="Teams"
          description="Manage project members, assign project roles, and collaborate on tasks."
        />

        {error ? <p role="alert" className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
        {notice ? <p role="status" className="rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</p> : null}

        {loading ? (
          <p role="status" className="text-sm text-neutral-500">Loading teams…</p>
        ) : !projects.length ? (
          <Card className="py-12 text-center">
            <Users className="mx-auto h-8 w-8 text-neutral-400" />
            <h2 className="mt-3 font-semibold text-neutral-900">
              {canCreateProject ? 'Create a project to start a team' : 'No project teams yet'}
            </h2>
            <p className="mt-1 text-sm text-neutral-500">
              {canCreateProject
                ? 'Project members can be assigned to that project’s tasks.'
                : 'Ask a project manager or admin to add you to a project team.'}
            </p>
            {canCreateProject ? (
              <Link
                to="/projects"
                className="mt-5 inline-flex rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
              >
                Go to projects
              </Link>
            ) : null}
          </Card>
        ) : (
          <Card className="max-w-3xl">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-neutral-900">Project team</h2>
                <p className="mt-1 text-sm text-neutral-500">Add registered users by email and manage their project roles.</p>
              </div>
              {projects.length > 1 ? (
                <label className="text-sm font-medium text-neutral-600">
                  Project
                  <select
                    value={selectedProjectId}
                    onChange={(event) => handleSelectProject(event.target.value)}
                    className="mt-1 block h-10 min-w-48 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                  >
                    {projects.map((project) => (
                      <option key={project._id} value={project._id}>{project.title}</option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>

            {selectedProject ? (
              <>
                <div className="mt-6 border-t border-neutral-100 pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-medium text-neutral-900">{selectedProject.title}</h3>
                    <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium capitalize text-neutral-600">
                      Your role: {currentProjectRole}
                    </span>
                  </div>

                  {canInvite ? (
                    <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={handleAddMember}>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="Member email address"
                        aria-label="Member email address"
                        className="h-10 min-w-0 flex-1 rounded-md border border-neutral-200 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                      />
                      {canManageRoles ? (
                        <select
                          aria-label="Initial project role"
                          value={inviteRole}
                          onChange={(event) => setInviteRole(event.target.value)}
                          className="h-10 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                        >
                          <option value="member">Member</option>
                          <option value="lead">Lead</option>
                        </select>
                      ) : null}
                      <Button type="submit" disabled={saving}>
                        {saving ? 'Adding…' : 'Add member'}
                      </Button>
                    </form>
                  ) : (
                    <p className="mt-3 text-sm text-neutral-500">
                      Only project owners, leads, or admins can add team members.
                    </p>
                  )}
                </div>

                <div className="mt-6 space-y-3 border-t border-neutral-100 pt-5">
                  <p className="text-sm font-medium text-neutral-600">
                    {members.length} {members.length === 1 ? 'member' : 'members'}
                  </p>
                  {members.map((member) => {
                    const memberId = String(member._id || member);
                    const memberName = member.name || 'Project member';
                    const isProjectOwner =
                      String(selectedProject.owner?._id || selectedProject.owner) === memberId;
                    const memberProjectRole = isProjectOwner
                      ? 'owner'
                      : selectedProject.memberRoles?.[memberId] || 'member';
                    const isUpdating = updatingMemberId === memberId;

                    return (
                      <div key={memberId} className="flex items-center gap-3 rounded-lg border border-neutral-200 px-4 py-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-sm font-semibold text-neutral-700">
                          {memberName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-neutral-900">{memberName}</p>
                          <p className="truncate text-xs text-neutral-500">{member.email || ''}</p>
                        </div>

                        {canManageRoles && !isProjectOwner ? (
                          <select
                            aria-label={`Project role for ${memberName}`}
                            value={memberProjectRole}
                            disabled={isUpdating}
                            onChange={(event) => handleRoleChange(memberId, event.target.value)}
                            className="h-8 rounded-md border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-800 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 disabled:opacity-50"
                          >
                            <option value="member">Member</option>
                            <option value="lead">Lead</option>
                          </select>
                        ) : (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              PROJECT_ROLE_STYLES[memberProjectRole] || PROJECT_ROLE_STYLES.member
                            }`}
                          >
                            {PROJECT_ROLE_LABELS[memberProjectRole] || 'Member'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            ) : null}
          </Card>
        )}
      </div>
    </PageLayout>
  );
}