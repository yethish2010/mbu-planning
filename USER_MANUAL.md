# MBU SmartCampus AI — User Manual

## 1. Purpose and scope

MBU SmartCampus AI is a role-based campus-planning application for maintaining campus infrastructure, academic structure, room inventory, schedules, allocations, bookings, availability, maintenance, and utilization reporting.

Your menu is determined by your assigned application role and any custom access paths. If a module is not visible, contact an Administrator rather than assuming the data is unavailable.

## 2. Sign in and basic navigation

1. Open the application URL supplied by your institution.
2. Enter your email address and password, then select **Sign In**.
3. If an administrator issued a temporary password, create a new password when prompted before continuing.
4. Use the left sidebar to open a module. Select a group, such as **Infrastructure & Rooms**, to expand its sub-menu.
5. On desktop, use the sidebar collapse button to show icons only. On mobile, use the navigation button in the header.
6. Select your profile menu and choose **Logout** when you finish.

Use the Dashboard as the starting point. It summarizes live room status, utilization, pending workflows, and role-specific shortcuts. Dashboard data refreshes automatically.

## 3. Roles and access

| Role family | Typical access |
| --- | --- |
| Master Admin, Admin, Administrator | Application administration, catalogs, users, infrastructure, academic data, scheduling, bookings, and reports. Master Admin can also create Master Admin accounts. |
| Dean (P&M), Deputy Dean (P&M), Infrastructure Manager | Infrastructure, allocations, schedules, approvals/allocations as assigned, and planning views. |
| Dean, HOD, Timetable Coordinator | Academic operations, timetable, availability, and permitted room-allocation or booking actions. |
| Faculty, Event Coordinator | Faculty directory, vacancy/live availability, and room-request workflows. |
| Maintenance Staff | Equipment and maintenance-related work. |
| Vice Chancellor, Pro-Chancellor, Registrar | Dashboard, selected operational views, analytics, reports, and digital twin. |

Access is intentionally granular. For example, an official-directory record does not automatically provide a login; administrators create user accounts separately and can link them when required.

## 4. First-time setup order

Set up data in the following sequence to avoid dependency messages:

1. **Campus Management**
2. **Building Management** (requires a campus)
3. **Block Management** (requires a campus and building)
4. **Floor Management** (requires a building)
5. **Room Management** (requires blocks and floors)
6. **School Management**
7. **Department Management** (requires a school)
8. Faculty, officials, users, timing profiles, calendars, allocations, schedules, and bookings.

The application prevents opening certain workflows until their required data exists. Create the missing records shown in the dependency notice, then return to the workflow.

## 5. Common table actions and Excel imports

Most management screens use the same pattern:

1. Select **Create _[record type]_** to add one record, or select an existing row to edit it.
2. Complete the required fields and select **Create** or **Update**.
3. Use **Export Excel** to download the currently managed data.
4. For bulk loading, select **Template**, complete the downloaded workbook, then select **Import Excel**.
5. Review the import result. Where available, download the **Import Audit** workbook to inspect row-level created, updated, skipped, and failed results.

Import templates include the current columns and instructions. Use those templates rather than reusing older workbooks. Imports generally update matching records instead of creating duplicates, but matching rules differ by module.

## 6. Infrastructure & Rooms

### Campuses, buildings, blocks, and floors

Use the hierarchy modules to define physical locations. When creating a child record, select its parent record carefully; room locations and availability views depend on this hierarchy.

### Room Management

Create each physical room with its location, room number/name, capacity, type, layout, usage category, and booking setting. Mark non-reservable or non-bookable spaces correctly so they are excluded from inappropriate booking, allocation, and timetable options.

Room layouts can represent normal rooms as well as shared, split, or nested spaces. Use parent/child room relationships only when the physical space actually follows that layout; otherwise availability and room counts can become misleading.

### Equipment, cameras, and maintenance

- **Equipment Management:** add and maintain equipment associated with rooms.
- **Camera Surveillance:** associate surveillance records with the appropriate building and room.
- **Maintenance:** record and track room-related maintenance work. Rooms in maintenance are reflected in availability views.
- **Digital Twin:** browse a visual, status-based representation of buildings, floors, and rooms. Filter it by building or status to locate available, occupied, maintenance, event-booked, or non-bookable rooms.

## 7. Academic structure, people, and catalogs

### Schools and departments

Create schools before departments. Every department must be assigned to a school.

### Faculty Directory and Faculty Profile Management

The **Faculty Directory** lets permitted users locate faculty and open an individual profile. **Faculty Profile Management** is used by administrators to create, update, import, and export faculty records, including professional and profile details.

### University Officials

Use this group to keep formal university positions separate from application access:

- **Official Directory:** create an official record whether or not that person needs a login. Link a user account only when the official uses the application.
- **Designation Catalog:** maintain university titles/designations and their functional categories.
- **Leadership Assignments / Department Responsibilities:** assign official responsibilities with their scope, effective dates, status, and remarks.
- **HOD Assignments:** create the official record, school, department, and active HOD designation first. An HOD assignment itself does not create login credentials.
- **Space Assignments:** associate officials with physical spaces after the location hierarchy and rooms are available.

**Application Role Catalog** is different from the Designation Catalog: it defines application access profiles, not university job titles. Mark an assigned role **Inactive** rather than deleting it.

### User Management

Administrators use **User Management** to create accounts, choose an application role, set school/department scope, set access type and scope, and issue or reset a temporary password. A new user must have a unique temporary password of at least eight characters. Leave the password blank when re-importing an existing user unless a reset is intended.

## 8. Academic operations

### Timing profiles and academic calendar

Configure timing profiles before creating schedules so session times are consistent. Use **Academic Calendar** to record applicable academic periods and exceptions; this data supports room-allocation and timetable behavior.

### Academic room allocation

Allocation is intentionally layered:

1. **School–HOD Academic Room Allocation:** assign rooms at the HOD/school layer.
2. **Department Room Mapping:** map eligible rooms to a department from the HOD allocation.
3. **Batch Room Allocation:** assign rooms to academic batches only after the matching department mapping and calendar exist.

For a split-room batch allocation, create one row for each room and use the same Split Allocation Group for those rows. Do not create batch allocation against a room that is not already mapped to the same department and semester.

### Schedule Records and Timetable View

Use **Schedule Records** to create, edit, import, and export academic schedule records. Required reference data includes rooms and departments. In imports, use a unique Room ID or canonical room number where possible; ambiguous room labels can link to the wrong physical space.

Use **Timetable View** to inspect the resulting schedule. It surfaces room and time conflicts and incorporates relevant temporary allocations. HOD users working across departments should select the correct department context on the Dashboard before opening timetable or booking links.

### Live availability and vacant rooms

- **Live Availability** shows room status for the selected context.
- **Vacant Rooms** focuses the same availability capability on currently usable vacant rooms.

Both views account for timetable occupancy, approved bookings, maintenance, bookability, and temporary allocations. Use them before requesting or assigning a room.

## 9. Room booking and additional-room workflow

### Submit a standard room request

1. Open **Academic Operations → Room Requests** or **Room Bookings**.
2. Create a request and select a department room.
3. Enter the event or purpose, date/time, capacity, and any requested notes.
4. Submit the request and use **View Details** to monitor its status and activity timeline.

A normal Department Room request requires a room selection.

### Request an additional room

Faculty, HODs, and Event Coordinators can select **Request Additional Room** when a suitable department room has not been selected or is unavailable.

1. Enter the event details, department, required capacity, and optional preferred building.
2. Submit without choosing a room.
3. The request initially shows **Additional Room** and **Allocation Pending**.
4. Track updates through **View Details**, which displays workflow summary, notes, and timestamped activity.

### Allocate and decide a request

Permitted approvers use the booking queue:

1. Open the relevant pending request. Dashboard workflow cards can open a pre-filtered queue.
2. Select **Find Vacant Rooms** to view matching available rooms.
3. Choose a room, select **Assign Room**, and add an allocation note if needed.
4. Select **Approve** or take the appropriate alternative action; approval of an additional-room request becomes available only after a room is assigned.
5. Add a decision remark. The requester can see the assigned decision-maker, note, and timeline.

Possible workflow states include **Pending**, **HOD Recommended**, **Approved**, **Rejected**, **Postponed**, **No Room Available**, **Awaiting Alternative Response**, **Waitlisted**, and **Clarification Required**.

If an alternative is proposed, the requester may accept or decline it. Acceptance returns the request to the relevant decision flow; declining can move it to **No Room Available**. Temporary allocations are shown in request details and are treated as occupied in timetable and vacancy checks for their allocation window.

## 10. Planning, analytics, and reports

- **AI Room Recommendation:** uses room information to suggest an appropriate room. Treat its result as a recommendation and confirm availability before committing an allocation.
- **Infrastructure Analytics:** review utilization and infrastructure indicators.
- **Utilization Reports:** filter and export usage, booking, and workflow reporting. Booking workflow reporting includes expanded statuses such as waitlist, clarification, no-room, and alternative-response states.
- **Performance Insights:** review performance-oriented operational metrics.

## 11. Practical troubleshooting

| Situation | What to do |
| --- | --- |
| A menu or action is missing | Your role or custom access does not include it. Ask an Administrator to review access. |
| A screen says a dependency is required | Create the listed master records first, then return to the screen. |
| A room cannot be selected | Confirm it is bookable/reservable, has the required capacity/type, is not in maintenance, and is not occupied in the selected time window. |
| An additional-room request cannot be approved | Assign a vacant room first. |
| An Excel import reports failures | Download the Import Audit, correct the specified rows, and re-import. |
| An imported schedule shows an unmatched or incorrect room | Use a unique Room ID or canonical room number, then correct and re-import the schedule. |
| A user is forced to change password | This is expected after an administrator has issued a temporary password. Create a secure replacement password. |

## 12. Operating guidelines

- Keep the campus location hierarchy accurate before bulk-importing rooms.
- Prefer templates generated by the current application version.
- Review room status and capacity before allocation decisions.
- Use **View Details** as the authoritative history for booking notes, decisions, and lifecycle events.
- Do not share temporary passwords or export files containing personal data outside authorized institutional channels.

---

This manual reflects the application modules and workflows implemented in this repository. Screen labels may be hidden where the signed-in role does not have access.
