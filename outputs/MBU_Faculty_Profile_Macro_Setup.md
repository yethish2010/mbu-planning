# MBU Faculty Profile Macro Setup

This workbook works best as a `department package`:

- profile data stays in Excel
- real CV and photo files stay in sibling folders beside the workbook
- Excel stores relative references like `FacultyFiles\CSE\Photos\...`
- macros help coordinators upload, open, and validate records

## What I changed

- Added a `Macro Setup` sheet inside [MBU_Faculty_Profile.xlsx](/D:/Smart_Campus/Hackathon/MBU_Faculty_Profile.xlsx).
- Created the VBA module [FacultyProfileMacros.bas](/D:/Smart_Campus/Hackathon/outputs/FacultyProfileMacros.bas).
- Added a ready folder/package guide in [Department_Package_Template](/D:/Smart_Campus/Hackathon/outputs/Department_Package_Template/README.md).

## Recommended design

Use the workbook department-wise with one coordinator per department.

- Coordinators can use:
  - `Upload CV`
  - `Upload Photo`
  - `Open CV`
  - `Open Photo`
  - `Open Faculty Folder`
  - `Validate Row`

## Important limitation

Excel-side buttons are workflow helpers, not true security boundaries. If someone already has folder access, they can still reach the files outside Excel.

For real control:

- Give coordinators access only to their department upload folder.
- Give admin-only access to any central archive or publication folder.
- Keep the workbook on institutional storage, not personal desktops.

## How to enable it

1. Open [MBU_Faculty_Profile.xlsx](/D:/Smart_Campus/Hackathon/MBU_Faculty_Profile.xlsx) in Microsoft Excel desktop.
2. Save a working copy as `MBU_Faculty_Profile.xlsm`.
3. Press `Alt+F11`.
4. In the VBA editor, use `File -> Import File...`.
5. Import [FacultyProfileMacros.bas](/D:/Smart_Campus/Hackathon/outputs/FacultyProfileMacros.bas).
6. No hardcoded machine path is required. The macro uses the workbook location automatically.
7. Return to the `Faculty Profile` sheet.
8. Add six buttons from `Developer -> Insert -> Button (Form Control)`.
9. Assign these macros:
   - `UploadCVForSelectedRow`
   - `UploadPhotoForSelectedRow`
   - `OpenCVForSelectedRow`
   - `OpenPhotoForSelectedRow`
   - `OpenFacultyFolderForSelectedRow`
   - `ValidateSelectedRow`
10. Save the workbook.
11. Test using one sample faculty row.

## Suggested button placement

Place the buttons near the top of the `Faculty Profile` sheet:

- `Upload CV`
- `Upload Photo`
- `Open CV`
- `Open Photo`
- `Open Faculty Folder`
- `Validate Row`

## Suggested workflow

1. Coordinator selects any cell in a faculty row.
2. Coordinator clicks `Upload CV` or `Upload Photo`.
3. Macro copies the file into a department folder and writes a relative path back into the row.
4. Coordinator or admin clicks `Open CV`, `Open Photo`, or `Open Faculty Folder` when they need the file.
5. Use `Validate Row` before sending the package to the central team.

## Folder structure

Keep the workbook and folders together:

```text
Department_Package/
  MBU_Faculty_Profile.xlsm
  FacultyFiles/
    Department_Name/
      CVs/
      Photos/
```

The macro creates these folders automatically when files are uploaded.

## My recommendation

This is a good setup if:

- each department has one trusted coordinator
- the workbook is used on Windows desktop Excel
- storage permissions are centrally controlled
- you want one portable package per department

This is not ideal if:

- every faculty member will use the workbook directly
- many users are on mixed devices
- you need strong audit/security without folder-level IT controls
