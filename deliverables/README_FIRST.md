MBU Faculty Department Package

Send this whole package as a zip to a department coordinator.

Contents:
- `MBU_Faculty_Profile_Department_Package.xlsm`
- `FacultyProfileMacros.bas`
- `README_FIRST.md`
- `Macro_Setup_Guide.md`
- `FacultyFiles\`
- `Archive\`

What the coordinator should do:
1. Extract the zip to a normal folder on a Windows system.
2. Open `MBU_Faculty_Profile_Department_Package.xlsm` in Microsoft Excel desktop.
3. Press `Alt + F11`.
4. Import `FacultyProfileMacros.bas`.
5. Return to Excel.
6. On the `Faculty Profile` sheet, add 6 buttons from `Developer -> Insert -> Button (Form Control)`.
7. Assign these macros:
   - `UploadCVForSelectedRow`
   - `UploadPhotoForSelectedRow`
   - `OpenCVForSelectedRow`
   - `OpenPhotoForSelectedRow`
   - `OpenFacultyFolderForSelectedRow`
   - `ValidateSelectedRow`

Recommended button labels:
- Upload CV
- Upload Photo
- Open CV
- Open Photo
- Open Faculty Folder
- Validate Row

Important:
- Keep the workbook together with the `FacultyFiles` and `Archive` folders.
- Move or share the whole extracted folder, not only the `.xlsm` file.
- The workbook stores relative file paths, so the full package should stay together.
