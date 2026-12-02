# 47 - Roles & Permissions: role and permission management, menu and pages by permission

Backend: spec file 63 and decision D91 in the backend folder. Written before the code (Agent.md rule).

## 1. Request

Hsu, 2026-11-17: three roles (Super Admin = system admin, Admin = everything, Academic Admin = academic management and
student features, may see user management data but not change it); roles and permissions are dynamic with CRUD;
Super Admin and Admin manage them. A new self-registered account gets Academic Admin (backend D90).

## 2. Backend contract used

- Login, refresh, Google sign-in and `GET /auth/me` return `user.permissions: string[]` (effective permission codes;
  Super Admin gets all).
- `GET/POST /roles`, `GET/PUT/DELETE /roles/{id}`, `PUT /roles/{id}/permissions` (body `{ permissionIds }`).
- `GET/POST /permissions`, `GET/PUT/DELETE /permissions/{id}`.
- `GET /users/roles`: active roles for the user form and the role filter.
- Error codes: `SYSTEM_ROLE_LOCKED`, `SYSTEM_PERMISSION_LOCKED`, `ROLE_IN_USE`, `ROLE_CODE_EXISTS`,
  `ROLE_NAME_EXISTS`, `PERMISSION_CODE_EXISTS`, `PERMISSION_NOT_FOUND`, `ROLE_NOT_FOUND`, `OWN_ROLE_CHANGE_NOT_ALLOWED`,
  `PERMISSION_NOT_HELD`, `SUPER_ADMIN_REQUIRED`, `VALIDATION_ERROR`, `ACCESS_DENIED`.

## 3. Permission helper

- `src/utils/permissions.ts`: `hasPermission(user, code)`, `hasAnyPermission(user, codes)` (an empty list means no
  permission is needed), `isSuperAdmin(user)`, the permission lists of section 4 (`PERMISSIONS`) and `roleLabel(user)`.
  A user whose roles include `SUPER_ADMIN` passes every check (also before the backend sends `permissions`). It is
  TypeScript, not JavaScript as first planned, because the TSX pages import it and the project has no `allowJs`.
- `AuthContext` exposes `permissions`, `hasPermission`, `hasAnyPermission`, and `refreshUser()` (calls `/auth/me` and
  updates the stored user), so a role change shows after the role page saves, without signing in again.
  `src/hooks/useAuth.d.ts` gives the TSX pages the types of `useAuth()`.
- The menu footer and the account panel show the signed-in user's name and role name (they showed a fixed name).

## 4. Menu and page access

Each menu entry and route names the permissions that open it (any one is enough):

| Menu entry / route | Permissions |
| --- | --- |
| Dashboard, Communication, Reports, Settings | none (pages without backend data) |
| User Management `/admin/users` | `USER_VIEW`, `USER_MANAGE`, `USER_APPROVE`, `ROLE_VIEW`, `ROLE_MANAGE` |
| Students | `STUDENT_*` |
| Semester, Faculty, Department, Lectures, Program, Courses, Course Sections, Enrollments | the matching `*_VIEW` / `*_MANAGE` |
| Class Timetable, Academic Terms | `TIMETABLE_*` |
| Assignments, Exams | `ACADEMIC_ACTIVITY_*` |
| Campus pages | `CAMPUS_VIEW`, `CAMPUS_MANAGE`, `CAMPUS_INFRASTRUCTURE_MANAGE` |
| AI Knowledge Base | `KNOWLEDGE_*` |
| AI Assistant, Test AI Knowledge | `ASSISTANT_USE` (Test AI Knowledge calls `POST /assistant/knowledge-test`) |
| Chat History, AI Feedback | `ASSISTANT_HISTORY_VIEW`, `ASSISTANT_FEEDBACK_MANAGE` |

- The sidebar hides entries the user cannot open, and a group with no visible child.
- A route the user cannot open shows a "You do not have access to this page" panel with a link to the Dashboard
  (component `NoAccess` inside the admin layout, page `pages/errors/NoAccessPage.jsx`, route wrapper
  `RequirePermission` around every `/admin` route). The URL stays.
- The rules live in `src/data/navigation.ts` (`permissions` on each destination) and are reused by the routes.

## 5. User Management

### 5.1 Tabs

- **Admin Users** tab: shown with `USER_VIEW`, `USER_MANAGE` or `USER_APPROVE`.
- **Roles & Permissions** tab: shown with `ROLE_VIEW` or `ROLE_MANAGE`. Replaces the "Not available right now" text.
- If only one tab is allowed it opens directly. Without a `USER_*` permission the user list, the waiting count and the
  role filter are not loaded.
- Without `USER_MANAGE`: no **Add Admin User**, no Edit or Delete in the details window. Without `USER_APPROVE`: no
  Approve or Reject. (The notice for a `403` comes from spec 46, section 8; its text now reads "Your role cannot see
  admin users ... Ask a Super Admin or an Admin if you need access.", because a Super Admin is no longer the only role
  that can.)

### 5.2 User form

The role select loads `GET /users/roles` (`getAssignableRoles` in `roleService.ts`) instead of the fixed `adminRoles`
list, which is removed. `Super Admin` is offered only to a Super Admin; an account's current role stays in the list
when it is edited. The role filter of the list uses the same call.

### 5.3 Roles & Permissions tab (new component `RolesPermissionsContent.tsx`)

Two sections, chosen with a small switch: **Roles** and **Permissions**.

**Roles**

- Table: name (with a "System" badge), code, description, users, permissions count ("All" for Super Admin), status,
  actions. Search box.
- **Add Role** (with `ROLE_MANAGE`): drawer with code (upper case, `A-Z 0-9 _`), name, description, active switch, and a
  permission checklist grouped by module with "select all in module".
- **Edit**: same drawer; code is read-only; for a system role the active switch is locked. Saving calls `PUT /roles/{id}`
  and, if the checklist changed, `PUT /roles/{id}/permissions`. Super Admin's role opens read-only ("Super Admin always
  has every permission").
- **Delete**: custom roles only, with a confirm window; `ROLE_IN_USE` shows "This role is assigned to N users. Give them
  another role first."
- Permissions the current user does not hold are disabled in the checklist for a non-Super Admin (backend rule
  `PERMISSION_NOT_HELD`), and a role the user holds cannot change permissions (`OWN_ROLE_CHANGE_NOT_ALLOWED`); the drawer
  explains it instead of failing on save.

**Permissions**

- Table grouped by module: code, name, description, "System" badge, roles count.
- **Add Permission** / **Edit** / **Delete** (with `ROLE_MANAGE`). System permissions: only name and description can
  change, no delete. The add drawer says: "A new permission does not open any page until a feature uses it."

Server messages are never shown as they are: each error code has a fixed text (`utils/apiError.ts`).

## 6. Files

New: `src/services/roleService.ts` (roles, permissions and `getAssignableRoles`), `src/types/role.ts`,
`src/utils/permissions.ts`, `src/utils/roles.ts` (form checks, grouping by module), `src/hooks/useAuth.d.ts`,
`src/components/users/RolesPermissionsContent.tsx`, `src/components/users/RoleDrawer.tsx`,
`src/components/users/PermissionDrawer.tsx`, `src/routes/RequirePermission.jsx`, `src/components/ui/NoAccess.tsx`,
`src/pages/errors/NoAccessPage.jsx`, `tests/roles-permissions.test.cjs`.

Changed: `AuthContext.jsx`, `authService.js` (`me`), `data/navigation.ts`, `Sidebar.tsx`, `TopNav.tsx`,
`AppRoutes.jsx`, `AdminUsersContent.tsx` (tabs, buttons, roles tab), `AddAdminUserContent.tsx` (role select),
`types/adminUser.ts` (`adminRoles` removed), `utils/apiError.ts`. `userService.js` is not changed.

## 7. Checks

`npx tsc --noEmit`, `npx eslint .`, `node --test tests/*.test.cjs`, `npm run build`.
