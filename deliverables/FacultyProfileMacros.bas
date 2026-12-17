Attribute VB_Name = "FacultyProfileMacros"
Option Explicit

Private Const PROFILE_SHEET As String = "Faculty Profile"
Private Const FIRST_DATA_ROW As Long = 3

Private Const COL_FACULTY_CODE As Long = 1
Private Const COL_FULL_NAME As Long = 2
Private Const COL_DESIGNATION As Long = 5
Private Const COL_DEPARTMENT As Long = 10
Private Const COL_OFFICIAL_EMAIL As Long = 11
Private Const COL_CV_FILE_NAME As Long = 40
Private Const COL_CV_FILE_PATH As Long = 41
Private Const COL_PHOTO_FILE_PATH As Long = 45

Public Sub UploadCVForSelectedRow()
    UploadFileForSelectedRow True
End Sub

Public Sub UploadPhotoForSelectedRow()
    UploadFileForSelectedRow False
End Sub

Public Sub OpenCVForSelectedRow()
    OpenStoredFileForSelectedRow True
End Sub

Public Sub OpenPhotoForSelectedRow()
    OpenStoredFileForSelectedRow False
End Sub

Public Sub OpenFacultyFolderForSelectedRow()
    Dim ws As Worksheet
    Dim rowNumber As Long
    Dim folderPath As String
    Dim departmentName As String

    Set ws = ThisWorkbook.Worksheets(PROFILE_SHEET)
    rowNumber = GetSelectedDataRow(ws)
    If rowNumber = 0 Then Exit Sub

    departmentName = Trim$(CStr(ws.Cells(rowNumber, COL_DEPARTMENT).Value))
    folderPath = BuildFacultyRootFolder(departmentName)
    EnsureFolderExists folderPath

    Shell "explorer.exe " & QuotePath(folderPath), vbNormalFocus
End Sub

Public Sub ValidateSelectedRow()
    Dim ws As Worksheet
    Dim rowNumber As Long
    Dim messageText As String

    Set ws = ThisWorkbook.Worksheets(PROFILE_SHEET)
    rowNumber = GetSelectedDataRow(ws)
    If rowNumber = 0 Then Exit Sub

    messageText = BuildValidationMessage(ws, rowNumber)
    If messageText = "" Then
        MsgBox "Row is ready. Required identity fields and file references look good.", vbInformation
    Else
        MsgBox "Please complete the following before finalizing:" & vbCrLf & vbCrLf & messageText, vbExclamation
    End If
End Sub

Private Sub UploadFileForSelectedRow(ByVal isCv As Boolean)
    Dim ws As Worksheet
    Dim rowNumber As Long
    Dim sourcePath As Variant
    Dim destinationFolder As String
    Dim destinationPath As String
    Dim relativePath As String
    Dim facultyCode As String
    Dim fullName As String
    Dim departmentName As String
    Dim extensionValue As String
    Dim safeFileName As String

    Set ws = ThisWorkbook.Worksheets(PROFILE_SHEET)
    rowNumber = GetSelectedDataRow(ws)
    If rowNumber = 0 Then Exit Sub

    facultyCode = Trim$(CStr(ws.Cells(rowNumber, COL_FACULTY_CODE).Value))
    fullName = Trim$(CStr(ws.Cells(rowNumber, COL_FULL_NAME).Value))
    departmentName = Trim$(CStr(ws.Cells(rowNumber, COL_DEPARTMENT).Value))

    If facultyCode = "" Or fullName = "" Or departmentName = "" Then
        MsgBox "Faculty Code, Full Name, and Department are required before uploading files.", vbExclamation
        Exit Sub
    End If

    If isCv Then
        sourcePath = Application.GetOpenFilename("PDF Files (*.pdf),*.pdf", , "Select CV File")
    Else
        sourcePath = Application.GetOpenFilename("Image Files (*.jpg;*.jpeg;*.png),*.jpg;*.jpeg;*.png", , "Select Faculty Photo")
    End If

    If VarType(sourcePath) = vbBoolean Then Exit Sub

    extensionValue = LCase$(Mid$(CStr(sourcePath), InStrRev(CStr(sourcePath), ".")))
    If isCv And extensionValue <> ".pdf" Then
        MsgBox "Please select a PDF file for the CV.", vbExclamation
        Exit Sub
    End If

    If Not isCv Then
        If extensionValue <> ".jpg" And extensionValue <> ".jpeg" And extensionValue <> ".png" Then
            MsgBox "Please select a JPG, JPEG, or PNG file for the faculty photo.", vbExclamation
            Exit Sub
        End If
    End If

    destinationFolder = BuildDestinationFolder(departmentName, isCv)
    EnsureFolderExists destinationFolder

    safeFileName = SanitizeFileName(facultyCode & "_" & fullName)
    If isCv Then
        safeFileName = safeFileName & "_CV" & extensionValue
    Else
        safeFileName = safeFileName & "_Photo" & extensionValue
    End If

    destinationPath = destinationFolder & "\" & safeFileName
    FileCopy CStr(sourcePath), destinationPath

    relativePath = BuildRelativePath(departmentName, isCv, safeFileName)

    If isCv Then
        ws.Cells(rowNumber, COL_CV_FILE_NAME).Value = safeFileName
        ws.Cells(rowNumber, COL_CV_FILE_PATH).Value = relativePath
    Else
        ws.Cells(rowNumber, COL_PHOTO_FILE_PATH).Value = relativePath
    End If

    MsgBox "File saved successfully:" & vbCrLf & relativePath, vbInformation
End Sub

Private Sub OpenStoredFileForSelectedRow(ByVal isCv As Boolean)
    Dim ws As Worksheet
    Dim rowNumber As Long
    Dim relativePath As String
    Dim fullPath As String

    Set ws = ThisWorkbook.Worksheets(PROFILE_SHEET)
    rowNumber = GetSelectedDataRow(ws)
    If rowNumber = 0 Then Exit Sub

    If isCv Then
        relativePath = Trim$(CStr(ws.Cells(rowNumber, COL_CV_FILE_PATH).Value))
    Else
        relativePath = Trim$(CStr(ws.Cells(rowNumber, COL_PHOTO_FILE_PATH).Value))
    End If

    If relativePath = "" Then
        MsgBox "No stored file reference is available for this row.", vbExclamation
        Exit Sub
    End If

    fullPath = ResolveStoredPath(relativePath)
    If Dir$(fullPath) = "" Then
        MsgBox "The file could not be found. Check that the workbook stays with its FacultyFiles folder." & vbCrLf & vbCrLf & fullPath, vbCritical
        Exit Sub
    End If

    ThisWorkbook.FollowHyperlink fullPath
End Sub

Private Function GetSelectedDataRow(ByVal ws As Worksheet) As Long
    Dim rowNumber As Long
    rowNumber = ActiveCell.Row

    If ActiveSheet.Name <> ws.Name Then
        MsgBox "Please select a row on the Faculty Profile sheet first.", vbExclamation
        GetSelectedDataRow = 0
        Exit Function
    End If

    If rowNumber < FIRST_DATA_ROW Then
        MsgBox "Please click any cell in the faculty data row you want to process.", vbExclamation
        GetSelectedDataRow = 0
        Exit Function
    End If

    GetSelectedDataRow = rowNumber
End Function

Private Function BuildValidationMessage(ByVal ws As Worksheet, ByVal rowNumber As Long) As String
    Dim issues As String

    If Trim$(CStr(ws.Cells(rowNumber, COL_FACULTY_CODE).Value)) = "" Then
        issues = issues & "- Faculty Code is missing." & vbCrLf
    End If
    If Trim$(CStr(ws.Cells(rowNumber, COL_FULL_NAME).Value)) = "" Then
        issues = issues & "- Full Name is missing." & vbCrLf
    End If
    If Trim$(CStr(ws.Cells(rowNumber, COL_DESIGNATION).Value)) = "" Then
        issues = issues & "- Designation is missing." & vbCrLf
    End If
    If Trim$(CStr(ws.Cells(rowNumber, COL_DEPARTMENT).Value)) = "" Then
        issues = issues & "- Department is missing." & vbCrLf
    End If
    If Trim$(CStr(ws.Cells(rowNumber, COL_OFFICIAL_EMAIL).Value)) = "" Then
        issues = issues & "- Official Email is missing." & vbCrLf
    End If
    If Trim$(CStr(ws.Cells(rowNumber, COL_CV_FILE_PATH).Value)) = "" Then
        issues = issues & "- CV has not been uploaded." & vbCrLf
    End If
    If Trim$(CStr(ws.Cells(rowNumber, COL_PHOTO_FILE_PATH).Value)) = "" Then
        issues = issues & "- Photo has not been uploaded." & vbCrLf
    End If

    BuildValidationMessage = issues
End Function

Private Function BuildFacultyRootFolder(ByVal departmentName As String) As String
    BuildFacultyRootFolder = GetBaseStorageFolder() & "\" & SanitizeFileName(DepartmentFolderName(departmentName))
End Function

Private Function BuildDestinationFolder(ByVal departmentName As String, ByVal isCv As Boolean) As String
    Dim rootFolder As String
    rootFolder = BuildFacultyRootFolder(departmentName)

    If isCv Then
        BuildDestinationFolder = rootFolder & "\CVs"
    Else
        BuildDestinationFolder = rootFolder & "\Photos"
    End If
End Function

Private Function BuildRelativePath(ByVal departmentName As String, ByVal isCv As Boolean, ByVal fileName As String) As String
    If isCv Then
        BuildRelativePath = "FacultyFiles\" & SanitizeFileName(DepartmentFolderName(departmentName)) & "\CVs\" & fileName
    Else
        BuildRelativePath = "FacultyFiles\" & SanitizeFileName(DepartmentFolderName(departmentName)) & "\Photos\" & fileName
    End If
End Function

Private Function ResolveStoredPath(ByVal storedPath As String) As String
    If InStr(storedPath, ":\") > 0 Then
        ResolveStoredPath = storedPath
    Else
        ResolveStoredPath = ThisWorkbook.Path & "\" & storedPath
    End If
End Function

Private Function DepartmentFolderName(ByVal departmentName As String) As String
    If Trim$(departmentName) = "" Then
        DepartmentFolderName = "General"
    Else
        DepartmentFolderName = departmentName
    End If
End Function

Private Function GetBaseStorageFolder() As String
    GetBaseStorageFolder = ThisWorkbook.Path & "\FacultyFiles"
End Function

Private Function SanitizeFileName(ByVal rawValue As String) As String
    Dim invalidChars As Variant
    Dim oneChar As Variant
    Dim cleanValue As String

    cleanValue = Trim$(rawValue)
    invalidChars = Array("\", "/", ":", "*", "?", """", "<", ">", "|")

    For Each oneChar In invalidChars
        cleanValue = Replace(cleanValue, CStr(oneChar), "_")
    Next oneChar

    cleanValue = Replace(cleanValue, vbCr, " ")
    cleanValue = Replace(cleanValue, vbLf, " ")
    cleanValue = Application.WorksheetFunction.Trim(cleanValue)

    If cleanValue = "" Then cleanValue = "Unnamed"
    SanitizeFileName = cleanValue
End Function

Private Sub EnsureFolderExists(ByVal folderPath As String)
    Dim pathParts() As String
    Dim currentPath As String
    Dim i As Long

    If Dir$(folderPath, vbDirectory) <> "" Then Exit Sub

    pathParts = Split(folderPath, "\")
    If UBound(pathParts) < 1 Then Exit Sub

    currentPath = pathParts(0) & "\"
    For i = 1 To UBound(pathParts)
        If currentPath = "" Then
            currentPath = pathParts(i)
        Else
            currentPath = currentPath & pathParts(i)
        End If

        If Dir$(currentPath, vbDirectory) = "" Then MkDir currentPath
        currentPath = currentPath & "\"
    Next i
End Sub

Private Function QuotePath(ByVal rawPath As String) As String
    QuotePath = """" & rawPath & """"
End Function
