import { PERMISSIONS, hasAnyPermission, type PermissionUser } from '../utils/permissions'
import { Activity, BarChart3, BookOpen, Bot, Building2, CalendarDays, GraduationCap, LayoutDashboard, ListChecks, Megaphone, Settings, Users, type LucideIcon } from 'lucide-react'

// Spec 47, section 4: `permissions` opens the entry (any one is enough); none
// or an empty list means every signed-in admin.
type Destination = { id: string; label: string; to?: string; permissions?: readonly string[] }
export type NavigationItem = Destination & { icon: LucideIcon; children?: Destination[] }

export const navigation: NavigationItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, to: '/admin/dashboard' },
  { id: 'users', label: 'User Management', icon: Users, to: '/admin/users', permissions: PERMISSIONS.userManagement },
  { id: 'students', label: 'Students', icon: GraduationCap, to: '/admin/students', permissions: PERMISSIONS.students },
  { id: 'academic', label: 'Academic Management', icon: BookOpen, children: [
    { id: 'semesters', label: 'Semester', to: '/admin/semesters', permissions: PERMISSIONS.semesters },
    { id: 'faculties', label: 'Faculty', to: '/admin/faculties', permissions: PERMISSIONS.faculties },
    { id: 'departments', label: 'Department', to: '/admin/departments', permissions: PERMISSIONS.departments },
    { id: 'lectures', label: 'Lectures', to: '/admin/lectures', permissions: PERMISSIONS.lecturers },
    { id: 'programs', label: 'Program', to: '/admin/programs', permissions: PERMISSIONS.programs },
    { id: 'courses', label: 'Courses', to: '/admin/courses', permissions: PERMISSIONS.courses },
    { id: 'sections', label: 'Course Sections', to: '/admin/sections', permissions: PERMISSIONS.sections },
    { id: 'enrollments', label: 'Enrollments', to: '/admin/enrollments', permissions: PERMISSIONS.enrollments },
  ] },
  { id: 'timetable', label: 'Timetable', icon: CalendarDays, children: [
    { id: 'class-timetable', label: 'Class Timetable', to: '/admin/timetable', permissions: PERMISSIONS.timetable },
    { id: 'academic-terms', label: 'Academic Terms', to: '/admin/academic-terms', permissions: PERMISSIONS.timetable },
  ] },
  // Spec 48: what the AI enrollment planner reads (grades, curricula and their planning rules).
  { id: 'planning', label: 'Enrollment Planning', icon: ListChecks, children: [
    { id: 'grading-schemes', label: 'Grading Schemes', to: '/admin/grading-schemes', permissions: PERMISSIONS.academicResults },
    { id: 'course-results', label: 'Course Results', to: '/admin/course-results', permissions: PERMISSIONS.academicResults },
    { id: 'curriculums', label: 'Curriculum Versions', to: '/admin/curriculums', permissions: PERMISSIONS.curriculums },
  ] },
  { id: 'activities', label: 'Academic Activities', icon: Activity, children: [
    { id: 'assignments', label: 'Assignments', to: '/admin/assignments', permissions: PERMISSIONS.activities },
    { id: 'exams', label: 'Exams', to: '/admin/exams', permissions: PERMISSIONS.activities },
  ] },
  { id: 'campus', label: 'Campus Management', icon: Building2, children: [
    { id: 'setup', label: 'Campus Setup', to: '/admin/campus-setup', permissions: PERMISSIONS.campus },
    { id: 'map', label: 'Campus Map', to: '/admin/campus-map', permissions: PERMISSIONS.campus },
    { id: 'buildings', label: 'Buildings', to: '/admin/buildings', permissions: PERMISSIONS.campus },
    { id: 'rooms', label: 'Rooms', to: '/admin/rooms', permissions: PERMISSIONS.campus },
    { id: 'places', label: 'Campus Places', to: '/admin/campus-places', permissions: PERMISSIONS.campus },
    { id: 'routes', label: 'Navigation Routes', to: '/admin/navigation-routes', permissions: PERMISSIONS.campus },
  ] },
  { id: 'ai', label: 'AI Management', icon: Bot, children: [
    { id: 'knowledge', label: 'AI Knowledge Base', to: '/admin/ai-knowledge-base', permissions: PERMISSIONS.knowledge },
    { id: 'test-knowledge', label: 'Test AI Knowledge', to: '/admin/test-ai-knowledge', permissions: PERMISSIONS.assistant },
    { id: 'assistant', label: 'AI Assistant', to: '/admin/ai-assistant', permissions: PERMISSIONS.assistant },
    { id: 'history', label: 'Chat History', to: '/admin/chat-history', permissions: PERMISSIONS.history },
    { id: 'feedback', label: 'AI Feedback', to: '/admin/ai-feedback', permissions: PERMISSIONS.history },
  ] },
  { id: 'communication', label: 'Communication', icon: Megaphone, children: [
    { id: 'announcements', label: 'Announcements', to: '/admin/announcements' },
    { id: 'notifications', label: 'Notifications', to: '/admin/notifications' },
    { id: 'reminders', label: 'Smart Reminders', to: '/admin/reminders' },
  ] },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3, to: '/admin/reports' },
  { id: 'settings', label: 'Settings', icon: Settings, children: [
    { id: 'university', label: 'University Settings', to: '/admin/university-settings' },
    { id: 'audit', label: 'Audit Logs', to: '/admin/audit-logs' },
  ] },
]

// Spec 47, section 4: the menu without the entries the user cannot open, and
// without a group that has no entry left.
export function visibleNavigation(user: PermissionUser | null | undefined): NavigationItem[] {
  return navigation.flatMap(item => {
    if (!item.children) return hasAnyPermission(user, item.permissions) ? [item] : []
    const children = item.children.filter(child => hasAnyPermission(user, child.permissions))
    return children.length ? [{ ...item, children }] : []
  })
}

// The permissions of the page at a path (/admin/courses/new uses those of
// /admin/courses). A path without an entry needs none.
export function pagePermissions(pathname: string): readonly string[] | undefined {
  const destinations = navigation.flatMap(item => item.children ? item.children : [item])
  const found = destinations.filter(item => item.to && (pathname === item.to || pathname.startsWith(`${item.to}/`)))
    .sort((a, b) => (b.to?.length ?? 0) - (a.to?.length ?? 0))[0]
  if (found) return found.permissions
  if (pathname === '/admin/lecturers') return PERMISSIONS.lecturers
  return undefined
}
