# Admin frontend implementation plan for AI enrollment planning

## Goal and scope

Implement five workflows in `frontend/senior-project-smart-ai-admin-panel` using the existing Spring Boot admin APIs. An administrator must be able to configure grading, finalize a student's result, publish curriculum rules from an uploaded document, and assign that curriculum to the student. The backend owns GPA, earned credits, prerequisite checks, and AI recommendations.

## 1. Integrate with the existing admin panel

Register the proposed UI routes in `src/routes/AppRoutes.jsx`. Update `src/data/navigation.ts`, the route permission mapping, and the existing Students detail view. Use `src/api/apiClient.js` for authenticated requests. All API paths below are relative to its `/api/v1/admin` base. Reuse the existing program, course, enrollment, student, semester and knowledge services for selectors.

| Workflow | Proposed UI entry | Read permission (either) | Write permission |
|---|---|---|---|
| Grading schemes | `/admin/grading-schemes` | ACADEMIC_RESULT_VIEW or ACADEMIC_RESULT_MANAGE | ACADEMIC_RESULT_MANAGE |
| Course results | `/admin/course-results` | ACADEMIC_RESULT_VIEW or ACADEMIC_RESULT_MANAGE | ACADEMIC_RESULT_MANAGE |
| Curriculum versions | `/admin/curriculums` | CURRICULUM_VIEW or CURRICULUM_MANAGE | CURRICULUM_MANAGE |
| Planning rules | `/admin/curriculums/:id/planning` | CURRICULUM_VIEW or CURRICULUM_MANAGE | CURRICULUM_MANAGE |
| Student curriculum assignment | Students → student details → Curriculum version | STUDENT_VIEW or STUDENT_MANAGE | STUDENT_MANAGE |

Guard direct routes and individual write actions. Apply the existing Knowledge Base permissions to document operations. Keep a readable detail screen available if a secondary lookup is forbidden. Distinguish loading, empty results, permission errors, and failed requests. Disable duplicate submissions and refresh saved state after successful writes.

## 2. Configure a grading scheme

| Action | API | Payload or response |
|---|---|---|
| List | GET /academic/grading-schemes | Array of schemes |
| Detail | GET /academic/grading-schemes/{id} | Definitions, editable, inUse, active, activationIssues |
| Create | POST /academic/grading-schemes | schemeCode, schemeName, description, repeatAttemptPolicy, definitions |
| Update | PUT /academic/grading-schemes/{id} | schemeName, description, repeatAttemptPolicy, complete definitions array |
| Set retake policy | PUT /academic/grading-schemes/{id}/repeat-policy | repeatAttemptPolicy |
| Activate | POST /academic/grading-schemes/{id}/activate | Empty body |

Render the approved grades in order: **A, B+, B, C+, C, D, F**. Each row sends `gradeCode`, `gradePoint`, `countsInGpa`, `earnsCredit`, and `passing`. Let the admin enter official points between 0.00 and 4.00 with up to two decimal places. Preserve zero as a valid value. A GPA-counting grade requires points. A credit-earning grade must pass. To activate, all seven grades need points in strictly descending order. Surface the server's activation issues.

Offer ALL_ATTEMPTS, LATEST_ATTEMPT and BEST_ATTEMPT. Display an unset policy explicitly. Honor editable and inUse. An in-use scheme with a missing policy supports setting it through the dedicated policy endpoint. Refresh the scheme list and active grade choices after activation.

## 3. Enter and finalize a course result

| Action | API | Parameters or body |
|---|---|---|
| List or find existing result | GET /academic/course-results | page, size, studentId, enrollmentId, semesterId, status |
| Grade choices | GET /academic/grading-schemes/active-definitions | Use the returned IDs |
| Create draft | POST /academic/course-results | enrollmentId, gradeDefinitionId |
| Update draft | PUT /academic/course-results/{id} | gradeDefinitionId |
| Finalize | POST /academic/course-results/{id}/finalize | Empty body |
| Correct finalized result | PUT /academic/course-results/{id} | gradeDefinitionId, correctionReason |

1. Select a student and an enrollment. Display the course, term, and section to distinguish repeat attempts. The backend accepts ACTIVE and WITHDRAWN enrollments.
2. Query by enrollmentId before creating a result. Open the existing row when found. On a duplicate conflict, reload it. If no active grades are available, explain the dependency and link authorized users to Grading schemes.
3. Save the selected grade as DRAFT. Present Finalize as a separate confirmed action identifying the student, course and grade. Show the returned resultStatus, grade point and credits attempted.
4. For FINALIZED results, provide Correct grade and require a nonblank correctionReason of up to 500 characters. Keep the displayed grade unchanged until the server accepts the correction.
5. Use zero-based pagination and read content and totalPages. Omit empty filters. The API rejects unsupported parameters such as search and sort.

## 4. Manage program curriculum versions

| Action | API |
|---|---|
| List versions | GET /curriculums?programId={programId}&page=0&size=20 |
| Read detail | GET /curriculums/{id} |
| Create | POST /curriculums |
| Edit | PUT /curriculums/{id} |
| Activate | PATCH /curriculums/{id}/activate |
| Archive | PATCH /curriculums/{id}/archive |

Create sends programId, versionCode, versionName, academicYearLabel, and optional description, effectiveFrom and effectiveTo. Edit sends the same editable fields excluding programId. Dates use YYYY-MM-DD. Show status and document count in the list, and provide an Open planning rules action for each version.

When the program has no active version, the backend creates the new version as ACTIVE. Otherwise it starts as ARCHIVED. Before activating another version, show which current version will be archived. Refresh both rows after success.

## 5. Connect a curriculum document and publish planning rules

### Link the document

The existing upload helper in `src/services/knowledgeService.ts` omits curriculumVersionId and its metadata editor preserves the current scope. Extend these forms so admins can complete either path.

| Starting point | Implementation |
|---|---|
| New file | Reuse POST /knowledge/documents/upload with multipart title, categoryId, academicYearLabel, optional description, file, and curriculumVersionId. |
| Previously uploaded unscoped file | Load GET /knowledge/documents/{id}. Confirm the scope change. PUT /knowledge/documents/{id} with the full current metadata, the chosen curriculumVersionId, and null programId and departmentId. |
| Already linked document | List GET /knowledge/documents?curriculumVersionId={id}&page=0&size=20 and allow paging. |
| Select planning source | PUT /curriculums/{id}/planning-source with the selected documentId. The backend resolves its current file revision. |

### Review and publish

| Action | API | Body |
|---|---|---|
| Read state | GET /curriculums/{id}/planning-rules | None |
| Save draft | PUT /curriculums/{id}/planning-rules/draft | Complete editable draft plus current revision |
| Publish | POST /curriculums/{id}/planning-rules/publish | Current saved revision, e.g. `{"revision":3}` |

Show the source filename, revision, processing status and eligibility. Handle NO_SOURCE with a picker, SOURCE_NOT_ELIGIBLE with source details, and SOURCE_FAILED with a link to existing processing controls. Poll while SOURCE_PROCESSING or IMPORT_PENDING. Cancel polling on navigation. For REVIEW_REQUIRED, show the editable import and allow manual entry. For PUBLISHED, show publication metadata and the separate serving flag.

| Draft component | Fields |
|---|---|
| Term and program credit limits | maxCreditsPerTerm, maxCreditsSource, programTotalCredits, programTotalSource |
| Requirement group | code, name, type, targetType, targetValue, source, courses |
| Group course | courseId, courseCode, printedCode, source |
| Prerequisite | courseId, courseCode, kind, prerequisiteCourseId, prerequisiteCourseCode, minimumGrade, rawText, source |

Use group types MAJOR_REQUIRED, ELECTIVE_POOL, UNSUPPORTED, target types ALL_COURSES, CREDITS, COURSE_COUNT, NONE, and prerequisite kinds NONE, REQUIRES, UNSUPPORTED. Retain source page and section, unresolved printed course codes and untouched rules. Map the server response into the draft request fields explicitly.

Show validation issue severity, message, field and source location. ERROR blocks publication. Keep warnings and informational findings visible. Require a successful save before publishing pending edits. If the backend rejects a stale revision, retain local edits and fetch the latest rules so the admin can reconcile changes. After publishing, reload the rules and display whether the planner is serving them.

## 6. Assign a curriculum version to a student

Load GET /students/{studentId}/curriculum-version when the admin opens the student's details. Show the assigned version, academic year and assignment date, or show Unassigned. Load the version picker from GET /curriculums filtered by the student's programId. Include active and archived versions with their status because older cohorts can use archived curricula.

Use PUT /students/{studentId}/curriculum-version with `{"curriculumVersionId":12}` to assign or replace, and `{"curriculumVersionId":null}` to clear. Confirm replacement and clearing. If the student has no program, direct the admin to set it first. On a program mismatch, refresh the student and available versions. Render the saved assignment from the response.

## 7. Acceptance checks against the development backend

- [ ] Create a grading scheme, enter all seven grade definitions and the retake policy, activate it, and verify the result form loads the active grade IDs.
- [ ] Save a draft grade, finalize it, reload it, and correct it with a reason. Verify a second result cannot be created for the same enrollment.
- [ ] Activate a second curriculum version for one program and verify the previous version is archived.
- [ ] Verify both a new upload and a previously uploaded unscoped document can be linked and selected as the planning source.
- [ ] Resolve an imported course reference, save the draft and publish. Verify blocking issues prevent publication, stale revisions preserve unsaved work, and an eligible published source reports serving=true.
- [ ] Assign a same-program curriculum to a development student, reload the assignment, and verify that a finalized grade satisfying a published prerequisite produces the expected eligibility in the existing student planner.
- [ ] Verify read-only accounts can view permitted data, manage accounts can perform authorized actions, and direct navigation respects the same permissions.
- [ ] Run npm run lint and npm run build in the admin frontend. Report any live acceptance check that could not be executed.
