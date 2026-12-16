'use client';
import { sb } from './supabase-browser';
import { loadProjectBundle } from './projectData';

// Everything the dashboard and the report need, loaded with the signed-in user's own access (RLS applies).
export async function loadProjectData() {
  const c = sb();
  const { data: s } = await c.auth.getSession();
  if (!s.session) { window.location.href = '/login'; return null; }
  const { data: projects } = await c.from('projects').select('*').order('created_at');
  const project = projects?.[0];
  if (!project || !project.verified || !project.keywords.length) { window.location.href = '/onboarding'; return null; }

  return loadProjectBundle(c, project);
}
