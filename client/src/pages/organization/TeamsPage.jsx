import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import PageLayout from '../../components/layout/PageLayout';
import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import projectService from '../../services/projectService';

export default function TeamsPage() {
  const { token, user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(Boolean(token));
  const [saving, setSaving] = useState(false);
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
  const members = selectedProject?.members || [];

  const handleAddMember = async (event) => {
    event.preventDefault();
    if (!selectedProject) return;

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updatedProject = await projectService.addMember(selectedProject._id, email, token);
      setProjects((currentProjects) => currentProjects.map(
        (project) => project._id === updatedProject._id ? updatedProject : project,
      ));
      setEmail('');
      setNotice('Team member added.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageLayout>
      <div className="space-y-8">
        <PageHeader
          eyebrow="Workspace"
          title="Teams"
          description="Manage project members and assign them to tasks."
        />

        {error ? <p role="alert" className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
        {notice ? <p role="status" className="rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</p> : null}

        {loading ? (
          <p role="status" className="text-sm text-neutral-500">Loading teams…</p>
        ) : !projects.length ? (
          <Card className="py-12 text-center">
            <Users className="mx-auto h-8 w-8 text-neutral-400" />
            <h2 className="mt-3 font-semibold text-neutral-900">Create a project to start a team</h2>
            <p className="mt-1 text-sm text-neutral-500">Project members can be assigned to that project’s tasks.</p>
            <Link to="/projects" className="mt-5 inline-flex rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800">
              Go to projects
            </Link>
          </Card>
        ) : (
          <Card className="max-w-3xl">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-neutral-900">Project team</h2>
                <p className="mt-1 text-sm text-neutral-500">Add registered users by email to collaborate on a project.</p>
              </div>
              {projects.length > 1 ? (
                <label className="text-sm font-medium text-neutral-600">
                  Project
                  <select
                    value={selectedProjectId}
                    onChange={(event) => setSelectedProjectId(event.target.value)}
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
                  <h3 className="font-medium text-neutral-900">{selectedProject.title}</h3>
                  {isOwner ? (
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
                      <Button type="submit" disabled={saving}>
                        {saving ? 'Adding…' : 'Add member'}
                      </Button>
                    </form>
                  ) : (
                    <p className="mt-3 text-sm text-neutral-500">Only the project owner can add team members.</p>
                  )}
                </div>

                <div className="mt-6 space-y-3 border-t border-neutral-100 pt-5">
                  <p className="text-sm font-medium text-neutral-600">{members.length} {members.length === 1 ? 'member' : 'members'}</p>
                  {members.map((member) => {
                    const memberId = member._id || member;
                    const memberName = member.name || 'Project member';
                    const isProjectOwner = String(selectedProject.owner?._id || selectedProject.owner) === String(memberId);
                    return (
                      <div key={memberId} className="flex items-center gap-3 rounded-lg border border-neutral-200 px-4 py-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-sm font-semibold text-neutral-700">
                          {memberName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-neutral-900">{memberName}</p>
                          <p className="truncate text-xs text-neutral-500">{member.email || ''}</p>
                        </div>
                        <span className="text-xs font-medium text-neutral-500">{isProjectOwner ? 'Owner' : 'Member'}</span>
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
