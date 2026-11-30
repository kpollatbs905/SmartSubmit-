/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  ShieldCheck, 
  Database, 
  ExternalLink, 
  Copy, 
  Check, 
  RefreshCw, 
  FileCode, 
  Server, 
  Sparkles, 
  HelpCircle, 
  Users, 
  GraduationCap, 
  Trash2, 
  Search, 
  AlertTriangle,
  BookOpen,
  KeyRound,
  Upload,
  FileSpreadsheet,
  Download,
  UserPlus,
  CloudUpload,
  ClipboardList
} from 'lucide-react';
import Swal from 'sweetalert2';
import { GoogleSheetConfig, Submission, Teacher, GradeLevel, StudentRosterItem } from '../types';
import { GRADE_LEVELS, ROOMS, SEMESTERS } from '../constants';
import { GOOGLE_APPS_SCRIPT_CODE } from '../services/googleScriptCode';
import { storageService, normalizeTeacherName, normalizeRoom } from '../services/storageService';
import { alertService } from '../services/alertService';

interface Props {
  sheetConfig: GoogleSheetConfig;
  submissions: Submission[];
  teachers: Teacher[];
  studentRoster: StudentRosterItem[];
  onConfigChange: (config: GoogleSheetConfig) => void;
  onTriggerSync: () => Promise<void>;
  onDataChange: () => void;
}

export default function AdminConfigView({
  sheetConfig,
  submissions,
  teachers,
  studentRoster,
  onConfigChange,
  onTriggerSync,
  onDataChange,
}: Props) {
  // Admin sub-tabs: 'roster' | 'students' | 'teachers' | 'config'
  const [adminTab, setAdminTab] = useState<'roster' | 'students' | 'teachers' | 'config'>('roster');

  // Search states for management
  const [studentSearch, setStudentSearch] = useState('');
  const [studentTeacherFilter, setStudentTeacherFilter] = useState('ALL');
  const [teacherSearch, setTeacherSearch] = useState('');

  // Sheet1 Classroom Student Roster Upload & Management states
  const [rosterMethod, setRosterMethod] = useState<'excel' | 'paste'>('excel');
  const [rosterUploadMode, setRosterUploadMode] = useState<'merge' | 'replaceRoom'>('replaceRoom');
  const [rosterGrade, setRosterGrade] = useState<GradeLevel>('ม.1');
  const [rosterRoom, setRosterRoom] = useState<string>('1');
  const [rosterYear, setRosterYear] = useState<string>('2569');
  const [rosterSemester, setRosterSemester] = useState<string>('2');
  const [pastedRosterText, setPastedRosterText] = useState('');
  const [parsedUploadStudents, setParsedUploadStudents] = useState<Array<{
    studentNumber: string;
    studentName: string;
    gradeLevel: GradeLevel;
    room: string;
    academicYear: string;
    semester: string;
  }>>([]);
  const [rosterFileName, setRosterFileName] = useState('');
  const [rosterFilterGrade, setRosterFilterGrade] = useState<string>('ALL');
  const [rosterFilterRoom, setRosterFilterRoom] = useState<string>('ALL');
  const [rosterSearch, setRosterSearch] = useState('');
  const [isUploadingSheet1, setIsUploadingSheet1] = useState(false);
  const [isPullingSheet1, setIsPullingSheet1] = useState(false);
  const [lastSheet1SyncAt, setLastSheet1SyncAt] = useState<string | null>(() => storageService.getLastRosterSheet1SyncAt());

  // Sheet config state
  const [sheetId, setSheetId] = useState(sheetConfig.sheetId || '');
  const [scriptUrl, setScriptUrl] = useState(sheetConfig.scriptUrl || '');
  const [copied, setCopied] = useState(false);
  const [testingPing, setTestingPing] = useState(false);

  // Classroom summary cards for Sheet1 roster
  const classroomSummary = useMemo(() => {
    const map = new Map<string, { gradeLevel: GradeLevel; room: string; count: number }>();
    studentRoster.forEach(item => {
      const r = normalizeRoom(item.room) || item.room;
      const key = `${item.gradeLevel}/${r}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { gradeLevel: item.gradeLevel, room: r, count: 1 });
      }
    });
    const gradeOrder = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
    return Array.from(map.values()).sort((a, b) => {
      const ga = gradeOrder.indexOf(a.gradeLevel);
      const gb = gradeOrder.indexOf(b.gradeLevel);
      if (ga !== gb) return ga - gb;
      return (parseInt(a.room, 10) || 999) - (parseInt(b.room, 10) || 999);
    });
  }, [studentRoster]);

  // Filtered Sheet1 student roster table
  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return studentRoster.filter(item => {
      const normR = normalizeRoom(item.room) || item.room;
      if (rosterFilterGrade !== 'ALL' && item.gradeLevel !== rosterFilterGrade) return false;
      if (rosterFilterRoom !== 'ALL' && normR !== rosterFilterRoom) return false;
      if (!q) return true;
      return (
        item.studentName.toLowerCase().includes(q) ||
        item.studentNumber.toLowerCase().includes(q) ||
        `${item.gradeLevel}/${normR}`.includes(q)
      );
    });
  }, [studentRoster, rosterFilterGrade, rosterFilterRoom, rosterSearch]);

  // Live preview of pasted student names for selected classroom
  const pastedPreviewStudents = useMemo(() => {
    if (!pastedRosterText.trim()) return [];
    return storageService.parseStudentRosterFromText(pastedRosterText, {
      gradeLevel: rosterGrade,
      room: rosterRoom,
      academicYear: rosterYear,
      semester: rosterSemester,
    });
  }, [pastedRosterText, rosterGrade, rosterRoom, rosterYear, rosterSemester]);

  // Filtered submissions for student management
  const filteredSubmissions = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return submissions.filter(s => {
      const matchTeacher =
        studentTeacherFilter === 'ALL' ||
        normalizeTeacherName(s.teacherName) === normalizeTeacherName(studentTeacherFilter);
      if (!matchTeacher) return false;
      if (!q) return true;
      return (
        s.studentName.toLowerCase().includes(q) ||
        s.studentNumber.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.subjectCode.toLowerCase().includes(q) ||
        s.assignmentName.toLowerCase().includes(q) ||
        `${s.gradeLevel}/${s.room}`.includes(q)
      );
    });
  }, [submissions, studentSearch, studentTeacherFilter]);

  // Filtered teachers for teacher management
  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(t => 
      t.fullName.toLowerCase().includes(q) ||
      t.username.toLowerCase().includes(q) ||
      t.department.toLowerCase().includes(q)
    );
  }, [teachers, teacherSearch]);

  // Handle Excel/CSV file selection for classroom student roster
  const handleRosterExcelSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRosterFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      const res = storageService.parseStudentRosterExcel(buffer);
      if (res.success && res.data && res.data.length > 0) {
        const normalized = res.data.map(st => ({
          studentNumber: st.studentNumber,
          studentName: st.studentName,
          gradeLevel: st.gradeLevel || rosterGrade,
          room: st.room || rosterRoom,
          academicYear: st.academicYear || rosterYear,
          semester: st.semester || rosterSemester,
        }));
        setParsedUploadStudents(normalized);
        alertService.success(
          'อ่านไฟล์รายชื่อนักเรียนสำเร็จ',
          `พบรายชื่อนักเรียนจำนวน ${normalized.length} คน พร้อมอัปโหลดขึ้น Sheet1`
        );
      } else {
        setParsedUploadStudents([]);
        alertService.error('ไม่สามารถอ่านไฟล์ได้', res.error || 'กรุณาตรวจสอบรูปแบบไฟล์ Excel/CSV');
      }
    } catch (err: any) {
      setParsedUploadStudents([]);
      alertService.error('เกิดข้อผิดพลาดในการอ่านไฟล์', err?.message || 'โปรดลองใหม่อีกครั้ง');
    } finally {
      e.target.value = '';
    }
  };

  // Upload classroom student list to Sheet1
  const executeUploadRosterToSheet1 = async (
    studentsToUpload: Array<{
      id?: string;
      studentNumber: string;
      studentName: string;
      gradeLevel: GradeLevel;
      room: string;
      academicYear: string;
      semester: string;
      importedAt?: string;
      importedBy?: string;
    }>,
    mode: 'merge' | 'replaceRoom' | 'replaceAll' = rosterUploadMode
  ) => {
    if (studentsToUpload.length === 0) {
      alertService.error('ไม่พบรายชื่อนักเรียน', 'กรุณาเลือกไฟล์ Excel/CSV หรือวางรายชื่อนักเรียนก่อนอัปโหลดขึ้น Sheet1');
      return;
    }

    try {
      setIsUploadingSheet1(true);
      alertService.loading(
        'กำลังอัปโหลดรายชื่อนักเรียนขึ้น Sheet1...',
        `กำลังส่งรายชื่อนักเรียน ${studentsToUpload.length} คน ไปจัดเก็บใน Google Sheet (Sheet1)`
      );
      const res = await storageService.uploadStudentRosterToSheet1(studentsToUpload, sheetConfig, {
        mode,
        targetGrade: rosterGrade,
        targetRoom: rosterRoom,
        teacherName: 'ผู้ดูแลระบบ',
      });
      alertService.close();

      if (res.success) {
        setLastSheet1SyncAt(storageService.getLastRosterSheet1SyncAt());
        setParsedUploadStudents([]);
        setRosterFileName('');
        setPastedRosterText('');
        onDataChange();
        await alertService.success('อัปโหลดรายชื่อนักเรียนขึ้น Sheet1 สำเร็จ! 🎉', res.message);
      } else {
        alertService.error('อัปโหลดไม่สำเร็จ', res.message);
      }
    } catch (err: any) {
      alertService.close();
      alertService.error('เกิดข้อผิดพลาด', err?.message || 'ไม่สามารถอัปโหลดขึ้น Sheet1 ได้');
    } finally {
      setIsUploadingSheet1(false);
    }
  };

  // Sync all local student roster to Sheet1 in 1 click
  const handleSyncAllRosterToSheet1 = async () => {
    if (studentRoster.length === 0) {
      alertService.info('ยังไม่มีรายชื่อนักเรียน', 'กรุณาอัปโหลดไฟล์ Excel หรือวางรายชื่อนักเรียนเป็นห้องก่อนส่งขึ้น Sheet1');
      return;
    }
    await executeUploadRosterToSheet1(studentRoster, 'replaceAll');
  };

  // Pull classroom student roster directly from Sheet1
  const handlePullRosterFromSheet1 = async () => {
    try {
      setIsPullingSheet1(true);
      alertService.loading('กำลังดึงรายชื่อนักเรียนจาก Sheet1...', 'กำลังเชื่อมต่อ Google Sheet เพื่อดึงรายชื่อนักเรียนทุกห้องล่าสุด');
      const res = await storageService.fetchStudentRosterFromSheet1(sheetConfig);
      alertService.close();

      if (res.success) {
        setLastSheet1SyncAt(storageService.getLastRosterSheet1SyncAt());
        onDataChange();
        alertService.success('ดึงรายชื่อนักเรียนจาก Sheet1 สำเร็จ! 🎉', res.message);
      } else {
        alertService.info('ยังไม่พบข้อมูลใน Sheet1', res.message);
      }
    } catch (err: any) {
      alertService.close();
      alertService.error('เกิดข้อผิดพลาด', err?.message || 'ไม่สามารถดึงข้อมูลจาก Sheet1 ได้');
    } finally {
      setIsPullingSheet1(false);
    }
  };

  // Delete single student from Sheet1 roster
  const handleDeleteRosterStudent = async (item: StudentRosterItem) => {
    const result = await Swal.fire({
      icon: 'warning',
      title: 'ลบรายชื่อนักเรียนออกจาก Sheet1?',
      html: `<div class="text-left font-['Kanit',sans-serif] text-xs text-gray-600 space-y-1">
        <p>นักเรียน: <strong class="text-gray-900">เลขที่ ${item.studentNumber} ${item.studentName}</strong></p>
        <p>ห้องเรียน: <strong>${item.gradeLevel}/${item.room}</strong></p>
      </div>`,
      showCancelButton: true,
      confirmButtonText: 'ยืนยันลบ',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#EF4444',
    });
    if (result.isConfirmed) {
      alertService.loading('กำลังลบรายชื่อ...', 'กำลังอัปเดตข้อมูลไปยัง Sheet1');
      await storageService.deleteStudentFromRoster(item.id, sheetConfig);
      alertService.close();
      onDataChange();
      alertService.success('ลบรายชื่อสำเร็จ', `ลบ ${item.studentName} ออกจากฐานข้อมูลและ Sheet1 แล้ว`);
    }
  };

  // Delete entire room from Sheet1 roster
  const handleDeleteRoomRoster = async (grade: GradeLevel, roomNum: string, count: number) => {
    const result = await Swal.fire({
      icon: 'warning',
      title: `ลบรายชื่อห้อง ${grade}/${roomNum} ทั้งห้อง?`,
      html: `<div class="text-left font-['Kanit',sans-serif] text-xs text-gray-600 space-y-1.5">
        <p>กำลังจะลบรายชื่อนักเรียนห้อง <strong>${grade}/${roomNum}</strong> จำนวน <strong>${count} คน</strong> ออกจากระบบและ <strong>Sheet1</strong></p>
        <p class="text-rose-600 font-semibold">⚠️ ข้อมูลการส่งงานเดิมจะไม่ถูกลบ ลบเฉพาะฐานข้อมูลรายชื่อนักเรียนในห้องนี้</p>
      </div>`,
      showCancelButton: true,
      confirmButtonText: 'ยืนยันลบทั้งห้อง',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#EF4444',
    });
    if (result.isConfirmed) {
      alertService.loading('กำลังลบรายชื่อทั้งห้อง...', `กำลังลบรายชื่อห้อง ${grade}/${roomNum} ออกจาก Sheet1`);
      await storageService.deleteRosterByRoom(grade, roomNum, 'ALL', 'ALL', sheetConfig);
      alertService.close();
      if (rosterFilterGrade === grade && rosterFilterRoom === roomNum) {
        setRosterFilterGrade('ALL');
        setRosterFilterRoom('ALL');
      }
      onDataChange();
      alertService.success('ลบรายชื่อห้องสำเร็จ', `ลบรายชื่อนักเรียนห้อง ${grade}/${roomNum} ออกจาก Sheet1 เรียบร้อยแล้ว`);
    }
  };

  // Delete student submission handler with SweetAlert2
  const handleDeleteStudentSubmission = async (submission: Submission) => {
    const result = await Swal.fire({
      icon: 'warning',
      title: 'ยืนยันการลบข้อมูลการส่งงาน?',
      html: `
        <div class="text-left font-['Kanit',sans-serif] space-y-2 text-sm text-gray-600">
          <p>คุณกำลังจะลบข้อมูลงานของ: <strong class="text-gray-900">${submission.studentName}</strong></p>
          <p>วิชา: <strong>${submission.subjectCode} ${submission.subjectName}</strong></p>
          <p>ชื่องาน: <strong>${submission.assignmentName}</strong></p>
          <p class="text-xs text-red-500 font-semibold pt-2">⚠️ การลบข้อมูลนี้จะลบออกจากระบบและส่งคำสั่งลบไปยัง Google Sheet</p>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'ยืนยันลบข้อมูล',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#EF4444',
      cancelButtonColor: '#6B7280',
      customClass: {
        popup: 'rounded-2xl font-[\'Kanit\',sans-serif]',
      },
    });

    if (result.isConfirmed) {
      alertService.loading('กำลังลบข้อมูล...', 'ระบบกำลังลบข้อมูลออกจากฐานข้อมูลและ Google Sheet');
      await storageService.deleteSubmission(submission.id, sheetConfig);
      alertService.close();

      await alertService.success(
        'ลบข้อมูลสำเร็จ!',
        `ลบข้อมูลการส่งงานของ ${submission.studentName} เรียบร้อยแล้ว`
      );
      onDataChange();
    }
  };

  // Delete teacher handler with SweetAlert2
  const handleDeleteTeacher = async (teacher: Teacher) => {
    const result = await Swal.fire({
      icon: 'warning',
      title: 'ยืนยันการลบข้อมูลครูผู้สอน?',
      html: `
        <div class="text-left font-['Kanit',sans-serif] space-y-2 text-sm text-gray-600">
          <p>คุณกำลังจะลบข้อมูลครู: <strong class="text-gray-900">${teacher.fullName}</strong></p>
          <p>กลุ่มสาระ: <strong>${teacher.department}</strong></p>
          <p>Username: <strong>${teacher.username}</strong></p>
          <p class="text-xs text-red-500 font-semibold pt-2">⚠️ การกระทำนี้ไม่สามารถย้อนกลับได้</p>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'ยืนยันลบครูผู้สอน',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#EF4444',
      cancelButtonColor: '#6B7280',
      customClass: {
        popup: 'rounded-2xl font-[\'Kanit\',sans-serif]',
      },
    });

    if (result.isConfirmed) {
      alertService.loading('กำลังลบข้อมูลครู...', 'กำลังดำเนินการลบออกจากฐานข้อมูล');
      await storageService.deleteTeacher(teacher.id, sheetConfig);
      alertService.close();

      await alertService.success(
        'ลบข้อมูลครูสำเร็จ!',
        `ลบข้อมูล ${teacher.fullName} เรียบร้อยแล้ว`
      );
      onDataChange();
    }
  };

  // Reset teacher credentials handler with SweetAlert2
  const handleResetTeacherCredentials = async (teacher: Teacher) => {
    const { value: formValues } = await Swal.fire({
      title: '🔑 รีเซ็ต Username / Password',
      html: `
        <div class="space-y-3 text-left pt-2 font-['Kanit',sans-serif]">
          <div class="bg-amber-50 p-3.5 rounded-2xl border border-amber-200 text-xs text-amber-900 space-y-1">
            <p>👩‍🏫 <strong>ชื่อครู:</strong> ${teacher.fullName}</p>
            <p>🏫 <strong>กลุ่มสาระ:</strong> ${teacher.department}</p>
            <p>🏷️ <strong>Username เดิม:</strong> <span class="font-mono font-bold">${teacher.username}</span></p>
            ${teacher.resetRequested ? '<p class="text-rose-600 font-bold flex items-center gap-1"><span>⚠️</span> ครูได้ส่งคำขอรีเซ็ตรหัสผ่านเข้ามาเมื่อ: ' + (teacher.resetRequestedAt || 'เร็วๆ นี้') + '</p>' : ''}
          </div>

          <div>
            <label class="block text-xs font-bold text-gray-700 mb-1">👤 Username ใหม่</label>
            <input 
              id="swal-reset-username" 
              type="text" 
              value="${teacher.username}" 
              placeholder="ระบุชื่อผู้ใช้ใหม่"
              class="w-full px-3.5 py-2.5 border border-purple-200 bg-white rounded-xl text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
          </div>

          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="block text-xs font-bold text-gray-700">🔑 Password ใหม่</label>
              <button 
                type="button" 
                id="swal-random-pass-btn" 
                class="text-[11px] text-violet-700 hover:text-violet-900 font-bold cursor-pointer underline"
              >
                🎲 สุ่มรหัสผ่าน
              </button>
            </div>
            <input 
              id="swal-reset-password" 
              type="text" 
              value="" 
              placeholder="กำหนดรหัสผ่านใหม่ (เช่น 1234 หรือ 8899)" 
              class="w-full px-3.5 py-2.5 border border-purple-200 bg-purple-50/20 rounded-xl text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: '💾 บันทึกการรีเซ็ต',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#7C3AED',
      cancelButtonColor: '#6B7280',
      customClass: {
        popup: 'rounded-3xl font-[\'Kanit\',sans-serif] border border-purple-100 shadow-2xl',
        confirmButton: 'px-5 py-2.5 rounded-xl font-bold text-xs',
        cancelButton: 'px-5 py-2.5 rounded-xl font-bold text-xs',
      },
      didOpen: () => {
        const randomBtn = document.getElementById('swal-random-pass-btn');
        const passInput = document.getElementById('swal-reset-password') as HTMLInputElement;
        if (randomBtn && passInput) {
          randomBtn.onclick = () => {
            const randomCode = Math.floor(1000 + Math.random() * 9000).toString();
            passInput.value = randomCode;
          };
        }
      },
      preConfirm: () => {
        const usernameInput = document.getElementById('swal-reset-username') as HTMLInputElement;
        const passwordInput = document.getElementById('swal-reset-password') as HTMLInputElement;
        const newUsername = usernameInput?.value?.trim();
        const newPassword = passwordInput?.value?.trim();

        if (!newUsername || !newPassword) {
          Swal.showValidationMessage('กรุณาระบุทั้ง Username และ Password ใหม่');
          return false;
        }

        return { newUsername, newPassword };
      }
    });

    if (formValues) {
      alertService.loading('กำลังรีเซ็ตรหัสผ่าน...', 'ระบบกำลังบันทึกและซิงค์ข้อมูล');
      const res = await storageService.resetTeacherCredentials(
        teacher.id,
        formValues.newUsername,
        formValues.newPassword,
        sheetConfig
      );
      alertService.close();

      if (res.success) {
        await Swal.fire({
          icon: 'success',
          title: 'รีเซ็ตข้อมูลสำเร็จ! 🎉',
          html: `
            <div class="text-left font-['Kanit',sans-serif] space-y-2.5 text-xs text-gray-700 pt-2">
              <p>รีเซ็ตข้อมูลการเข้าสู่ระบบของ <strong class="text-violet-700 font-bold">${teacher.fullName}</strong> เรียบร้อยแล้ว</p>
              <div class="bg-violet-50 p-3.5 rounded-2xl border border-violet-200 space-y-1.5 font-mono text-xs">
                <div class="flex justify-between items-center">
                  <span class="text-gray-500 font-sans">Username ใหม่:</span>
                  <strong class="text-violet-900 bg-white px-2 py-0.5 rounded-md border border-violet-100">${formValues.newUsername}</strong>
                </div>
                <div class="flex justify-between items-center">
                  <span class="text-gray-500 font-sans">Password ใหม่:</span>
                  <strong class="text-violet-900 bg-white px-2 py-0.5 rounded-md border border-violet-100">${formValues.newPassword}</strong>
                </div>
              </div>
              <p class="text-[11px] text-gray-500">คุณสามารถแจ้งข้อมูลเข้าสู่ระบบใหม่นี้ให้แก่คุณครูเพื่อใช้เข้าสู่ระบบได้ทันที 🌸</p>
            </div>
          `,
          confirmButtonText: 'ตกลง ✨',
          confirmButtonColor: '#7C3AED',
          customClass: {
            popup: 'rounded-3xl font-[\'Kanit\',sans-serif] border border-purple-100 shadow-2xl',
            confirmButton: 'px-5 py-2.5 rounded-xl font-bold',
          },
        });
        onDataChange();
      } else {
        alertService.error('การรีเซ็ตไม่สำเร็จ', res.message);
      }
    }
  };

  // Save sheet config
  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const newConfig: GoogleSheetConfig = {
      ...sheetConfig,
      sheetId: sheetId.trim(),
      scriptUrl: scriptUrl.trim(),
    };
    storageService.saveSheetConfig(newConfig);
    onConfigChange(newConfig);
    alertService.success('บันทึกการตั้งค่าสำเร็จ', 'ข้อมูลการเชื่อมต่อ Google Sheets และ Apps Script ได้รับการบันทึกแล้ว');
  };

  // Ping test
  const handleTestConnection = async () => {
    if (!scriptUrl.trim()) {
      alertService.error('กรุณาระบุ URL ของ Google Apps Script', 'ยังไม่ได้ระบุ Web App URL');
      return;
    }

    try {
      setTestingPing(true);
      alertService.loading('กำลังทดสอบการเชื่อมต่อ...', 'ส่งคำขอ Ping ไปยัง Google Apps Script Web App');

      const pingUrl = `${scriptUrl.trim()}${scriptUrl.includes('?') ? '&' : '?'}action=ping&t=${Date.now()}`;
      const res = await fetch(pingUrl);
      const data = await res.json();

      alertService.close();

      if (data.status === 'success') {
        alertService.success('เชื่อมต่อสำเร็จ! 🎉', data.message || 'Google Apps Script ตอบกลับเป็นปกติ พร้อมใช้งาน');
      } else {
        alertService.error('การตอบกลับมีข้อผิดพลาด', data.message || 'โปรดตรวจสอบการ Deploy');
      }
    } catch (err: any) {
      alertService.close();
      alertService.info(
        'ผลการทดสอบการเชื่อมต่อ',
        'หากเบราว์เซอร์ติดบล็อก CORS ไม่ต้องกังวล ระบบการส่งงานใช้งานโหมด no-cors กับ Google Apps Script ซึ่งสามารถบันทึกข้อมูลได้จริงตามปกติ กรุณากดปุ่ม "ซิงค์ดึงข้อมูลสด" เพื่อทดสอบอีกครั้ง'
      );
    } finally {
      setTestingPing(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      setCopied(true);
      alertService.success('คัดลอกโค้ด GS สำเร็จ!', 'คุณสามารถนำโค้ดไปวางใน Extensions > Apps Script บน Google Sheets ได้ทันที');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alertService.error('ไม่สามารถคัดลอกอัตโนมัติได้', 'โปรดเลือกและคัดลอกจากกล่องข้อความด้านล่าง');
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-white/95 via-purple-50/60 to-pink-50/60 backdrop-blur-md rounded-3xl p-6 md:p-8 shadow-xl shadow-purple-100/40 border border-purple-100/80">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-100/80 text-amber-900 border border-amber-200 rounded-full text-xs font-semibold mb-2 shadow-xs">
              <span>🔒</span>
              <span>ส่วนจัดการระบบและฐานข้อมูล (ADMIN)</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900 flex items-center gap-2">
              <span>ระบบจัดการข้อมูลและตั้งค่าชีต</span>
              <span>⚙️</span>
            </h1>
            <p className="text-xs md:text-sm text-gray-500 mt-1">
              โรงเรียนท่าบ่อ • จัดการค้นหาและลบข้อมูลนักเรียน ข้อมูลครูผู้สอน และตั้งค่าเชื่อมต่อ Apps Script 🌸
            </p>
          </div>

          {/* Sub Navigation Tabs */}
          <div className="flex flex-wrap bg-purple-100/60 p-1.5 rounded-2xl gap-1 border border-purple-200/60">
            <button
              onClick={() => setAdminTab('roster')}
              className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
                adminTab === 'roster'
                  ? 'bg-white text-teal-800 shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>📋</span>
              <span>รายชื่อนักเรียนเป็นห้อง (Sheet1: {studentRoster.length})</span>
            </button>
            <button
              onClick={() => setAdminTab('students')}
              className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
                adminTab === 'students'
                  ? 'bg-white text-violet-800 shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>🧑‍🎓</span>
              <span>ลบข้อมูลการส่งงาน ({submissions.length})</span>
            </button>
            <button
              onClick={() => setAdminTab('teachers')}
              className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
                adminTab === 'teachers'
                  ? 'bg-white text-violet-800 shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>👩‍🏫</span>
              <span>จัดการครู/รีเซ็ตรหัสผ่าน ({teachers.length})</span>
              {teachers.some(t => t.resetRequested) && (
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" title="มีคำขอรีเซ็ตรหัสผ่าน" />
              )}
            </button>
            <button
              onClick={() => setAdminTab('config')}
              className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
                adminTab === 'config'
                  ? 'bg-white text-violet-800 shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>⚙️</span>
              <span>ตั้งค่าชีต & โค้ด GS</span>
            </button>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* TAB 0: อัปโหลดรายชื่อนักเรียนเป็นห้องขึ้น Sheet1 */}
      {/* ---------------------------------------------------------------- */}
      {adminTab === 'roster' && (
        <div className="space-y-6">
          {/* Upload Panel */}
          <div className="bg-gradient-to-br from-teal-50/95 via-white to-emerald-50/90 backdrop-blur-md rounded-3xl p-6 md:p-7 shadow-xl border-2 border-teal-200/80 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-teal-100 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-teal-600 text-white rounded-full text-[11px] font-bold mb-2 shadow-xs">
                  <CloudUpload size={13} />
                  <span>Sheet1 • ฐานข้อมูลรายชื่อนักเรียนเป็นห้องสำหรับทุกระบบ</span>
                </div>
                <h2 className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
                  <span>อัปโหลดรายชื่อนักเรียนเป็นห้องขึ้น Google Sheet (Sheet1)</span>
                </h2>
                <p className="text-xs text-gray-600 mt-0.5">
                  รายชื่อนักเรียนแต่ละห้องที่อัปโหลดเก็บไว้ใน <strong>Sheet1</strong> จะถูกดึงไปใช้งานอัตโนมัติในทุกระบบ (หน้าส่งงานนักเรียน, หน้าตรวจสอบสถานะ/รายงานครบห้อง, และระบบตรวจงานครูผู้สอน)
                  {lastSheet1SyncAt && (
                    <span className="ml-2 text-teal-700 font-semibold">• ซิงค์ Sheet1 ล่าสุด: {lastSheet1SyncAt}</span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncAllRosterToSheet1}
                  disabled={isUploadingSheet1 || studentRoster.length === 0}
                  className="px-4 py-2.5 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-teal-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all"
                >
                  <CloudUpload size={14} />
                  <span>อัปโหลดทั้งหมดขึ้น Sheet1 ({studentRoster.length} คน)</span>
                </button>

                <button
                  type="button"
                  onClick={handlePullRosterFromSheet1}
                  disabled={isPullingSheet1}
                  className="px-3.5 py-2.5 bg-white hover:bg-teal-50 text-teal-800 border border-teal-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all"
                >
                  <RefreshCw size={13} className={isPullingSheet1 ? 'animate-spin' : ''} />
                  <span>ดึงรายชื่อจาก Sheet1</span>
                </button>

                {sheetConfig.sheetId && (
                  <a
                    href={`https://docs.google.com/spreadsheets/d/${sheetConfig.sheetId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-1 transition-all"
                  >
                    <span>เปิด Sheet1</span>
                    <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>

            {/* Target Classroom Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-white/80 p-4 rounded-2xl border border-teal-100">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">🏫 ระดับชั้น</label>
                <select
                  value={rosterGrade}
                  onChange={(e) => setRosterGrade(e.target.value as GradeLevel)}
                  className="w-full px-3 py-2 bg-teal-50/50 border border-teal-200 rounded-xl text-xs font-bold text-teal-950 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400"
                >
                  {GRADE_LEVELS.map(g => (
                    <option key={g} value={g}>ชั้น {g}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">🚪 ห้องเรียน</label>
                <select
                  value={rosterRoom}
                  onChange={(e) => setRosterRoom(e.target.value)}
                  className="w-full px-3 py-2 bg-teal-50/50 border border-teal-200 rounded-xl text-xs font-bold text-teal-950 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400"
                >
                  {ROOMS.map(r => (
                    <option key={r} value={r}>ห้อง {rosterGrade}/{r}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">📅 ปีการศึกษา</label>
                <select
                  value={rosterYear}
                  onChange={(e) => setRosterYear(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-teal-200 rounded-xl text-xs font-bold text-gray-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400"
                >
                  <option value="2569">2569</option>
                  <option value="2568">2568</option>
                  <option value="2567">2567</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">📆 ภาคเรียน</label>
                <select
                  value={rosterSemester}
                  onChange={(e) => setRosterSemester(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-teal-200 rounded-xl text-xs font-bold text-gray-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400"
                >
                  {SEMESTERS.map(s => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <label className="block text-[11px] font-bold text-gray-700 mb-1">🔄 รูปแบบการบันทึก</label>
                <select
                  value={rosterUploadMode}
                  onChange={(e) => setRosterUploadMode(e.target.value as 'merge' | 'replaceRoom')}
                  className="w-full px-3 py-2 bg-amber-50/70 border border-amber-200 rounded-xl text-xs font-bold text-amber-950 cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  <option value="replaceRoom">แทนที่รายชื่อเดิมของห้องนี้</option>
                  <option value="merge">เพิ่มรวมกับรายชื่อเดิม</option>
                </select>
              </div>
            </div>

            {/* Method Switcher */}
            <div className="flex flex-wrap bg-teal-100/60 p-1 rounded-xl gap-1 border border-teal-200/70 w-fit">
              <button
                type="button"
                onClick={() => setRosterMethod('excel')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  rosterMethod === 'excel' ? 'bg-white text-teal-800 shadow-xs' : 'text-teal-900/70 hover:text-teal-950'
                }`}
              >
                <FileSpreadsheet size={13} />
                <span>อัปโหลดไฟล์ Excel / CSV (เป็นห้อง หรือหลายห้อง)</span>
              </button>
              <button
                type="button"
                onClick={() => setRosterMethod('paste')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  rosterMethod === 'paste' ? 'bg-white text-teal-800 shadow-xs' : 'text-teal-900/70 hover:text-teal-950'
                }`}
              >
                <ClipboardList size={13} />
                <span>วางรายชื่อนักเรียนห้อง {rosterGrade}/{rosterRoom}</span>
              </button>
            </div>

            {/* Method 1: Excel/CSV Upload */}
            {rosterMethod === 'excel' && (
              <div className="bg-white/90 rounded-2xl p-4 border border-teal-100 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-gray-600 space-y-1">
                    <p className="font-bold text-gray-800">
                      อัปโหลดไฟล์รายชื่อนักเรียน (.xlsx, .xls, .csv) สำหรับห้อง {rosterGrade}/{rosterRoom}
                    </p>
                    <p>
                      รองรับคอลัมน์ <strong>เลขที่, ชื่อ-นามสกุล</strong> (หากในไฟล์ไม่มีคอลัมน์ชั้น/ห้อง ระบบจะใช้ <strong>{rosterGrade}/{rosterRoom}</strong> ที่เลือกด้านบนให้อัตโนมัติ)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => storageService.downloadStudentRosterTemplate(rosterGrade, rosterRoom, rosterYear, rosterSemester)}
                      className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download size={13} />
                      <span>ดาวน์โหลดแม่แบบ ({rosterGrade}/{rosterRoom})</span>
                    </button>
                    <label className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs">
                      <Upload size={13} />
                      <span>เลือกไฟล์ Excel/CSV</span>
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        onChange={handleRosterExcelSelect}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {parsedUploadStudents.length > 0 && (
                  <div className="border-t border-teal-100 pt-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-teal-800">
                        ✅ พร้อมอัปโหลดจากไฟล์ "{rosterFileName}" จำนวน {parsedUploadStudents.length} คน ขึ้น Sheet1
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setParsedUploadStudents([]);
                            setRosterFileName('');
                          }}
                          className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          disabled={isUploadingSheet1}
                          onClick={() => executeUploadRosterToSheet1(parsedUploadStudents, rosterUploadMode)}
                          className="px-4 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                        >
                          <CloudUpload size={13} />
                          <span>ยืนยันอัปโหลดขึ้น Sheet1 ({parsedUploadStudents.length} คน)</span>
                        </button>
                      </div>
                    </div>
                    <div className="max-h-44 overflow-y-auto rounded-xl border border-teal-100 bg-teal-50/30 p-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-xs">
                      {parsedUploadStudents.map((st, idx) => (
                        <div key={`${st.gradeLevel}-${st.room}-${st.studentNumber}-${idx}`} className="bg-white px-2.5 py-1.5 rounded-lg border border-teal-100 truncate">
                          <span className="font-bold text-teal-700 mr-1">[{st.gradeLevel}/{st.room} #{st.studentNumber}]</span>
                          <span className="font-semibold text-gray-900">{st.studentName}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Method 2: Paste Student Names for Selected Classroom */}
            {rosterMethod === 'paste' && (
              <div className="bg-white/90 rounded-2xl p-4 border border-teal-100 space-y-3">
                <label className="block text-xs font-bold text-gray-800">
                  วางรายชื่อนักเรียนห้อง <span className="text-teal-700">{rosterGrade}/{rosterRoom}</span> (บรรทัดละ 1 คน เช่น <code>1. ด.ช. ภูริพัฒน์ วงศ์สว่าง</code> หรือคัดลอกวางจาก Excel ได้เลย)
                </label>

                <textarea
                  rows={6}
                  value={pastedRosterText}
                  onChange={(e) => setPastedRosterText(e.target.value)}
                  placeholder={'ตัวอย่าง:\n1. ด.ช. ภูริพัฒน์ วงศ์สว่าง\n2. ด.ช. กิตติศักดิ์ เจริญพร\n3. ด.ญ. กัญญารัตน์ มณีฉาย\n4. ด.ญ. ณัฐธิดา สุขเกษม'}
                  className="w-full p-3 bg-gray-50 border border-teal-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-400"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-teal-800">
                    ตรวจพบรายชื่อนักเรียนห้อง <strong>{rosterGrade}/{rosterRoom}</strong> พร้อมอัปโหลด: <strong>{pastedPreviewStudents.length}</strong> คน
                  </span>
                  <button
                    type="button"
                    disabled={isUploadingSheet1 || pastedPreviewStudents.length === 0}
                    onClick={() => executeUploadRosterToSheet1(pastedPreviewStudents, rosterUploadMode)}
                    className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
                  >
                    <CloudUpload size={14} />
                    <span>อัปโหลดห้อง {rosterGrade}/{rosterRoom} ขึ้น Sheet1 ({pastedPreviewStudents.length} คน)</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Classroom Summary + Roster Table */}
          <div className="bg-white/95 backdrop-blur-md rounded-3xl p-6 md:p-8 shadow-xl border border-white/60 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Users size={20} className="text-teal-600" />
                  รายชื่อนักเรียนทั้งหมดที่จัดเก็บใน Sheet1 ({studentRoster.length} คน • {classroomSummary.length} ห้อง)
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  คลิกเลือกห้องเรียนด้านล่างเพื่อดูหรือจัดการรายชื่อนักเรียนของแต่ละห้อง
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={rosterFilterGrade}
                  onChange={(e) => setRosterFilterGrade(e.target.value)}
                  className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 cursor-pointer"
                >
                  <option value="ALL">ทุกชั้น</option>
                  {GRADE_LEVELS.map(g => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
                <select
                  value={rosterFilterRoom}
                  onChange={(e) => setRosterFilterRoom(e.target.value)}
                  className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 cursor-pointer"
                >
                  <option value="ALL">ทุกห้อง</option>
                  {ROOMS.map(r => (
                    <option key={r} value={r}>ห้อง {r}</option>
                  ))}
                </select>
                <div className="relative w-full sm:w-56">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                  <input
                    type="text"
                    value={rosterSearch}
                    onChange={(e) => setRosterSearch(e.target.value)}
                    placeholder="ค้นหาชื่อ หรือเลขที่..."
                    className="w-full pl-8 pr-7 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  {rosterSearch && (
                    <button
                      onClick={() => setRosterSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Classroom Quick Summary Badges */}
            {classroomSummary.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRosterFilterGrade('ALL');
                    setRosterFilterRoom('ALL');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    rosterFilterGrade === 'ALL' && rosterFilterRoom === 'ALL'
                      ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-teal-50'
                  }`}
                >
                  ทั้งหมด ({studentRoster.length} คน)
                </button>
                {classroomSummary.map(c => {
                  const isActive = rosterFilterGrade === c.gradeLevel && rosterFilterRoom === c.room;
                  return (
                    <div key={`${c.gradeLevel}/${c.room}`} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setRosterFilterGrade(c.gradeLevel);
                          setRosterFilterRoom(c.room);
                        }}
                        className={`px-3 py-1.5 rounded-l-xl text-xs font-bold border transition-all cursor-pointer ${
                          isActive
                            ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                            : 'bg-teal-50/70 text-teal-900 border-teal-200 hover:bg-teal-100'
                        }`}
                      >
                        ห้อง {c.gradeLevel}/{c.room} ({c.count} คน)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRoomRoster(c.gradeLevel, c.room, c.count)}
                        title={`ลบรายชื่อห้อง ${c.gradeLevel}/${c.room} ทั้งห้องออกจาก Sheet1`}
                        className="px-2 py-1.5 rounded-r-xl text-xs font-bold bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-l-0 border-rose-200 transition-colors cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {filteredRoster.length === 0 ? (
              <div className="text-center py-12 text-gray-400 text-sm">
                {studentRoster.length === 0
                  ? 'ยังไม่มีรายชื่อนักเรียนในระบบ กรุณาอัปโหลดไฟล์ Excel หรือวางรายชื่อนักเรียนเป็นห้องด้านบน เพื่อบันทึกขึ้น Sheet1'
                  : 'ไม่พบรายชื่อนักเรียนที่ตรงกับเงื่อนไขการค้นหา'}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[460px] overflow-y-auto rounded-2xl border border-gray-100">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-gray-50 text-[11px] font-bold text-gray-600 uppercase border-b border-gray-200">
                      <th className="py-3 px-3 text-center w-24">ชั้น/ห้อง</th>
                      <th className="py-3 px-3 text-center w-16">เลขที่</th>
                      <th className="py-3 px-3">ชื่อ-นามสกุล นักเรียน</th>
                      <th className="py-3 px-3 text-center">ปีการศึกษา/เทอม</th>
                      <th className="py-3 px-3 text-center">อัปเดตล่าสุด</th>
                      <th className="py-3 px-3 text-center w-20">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs">
                    {filteredRoster.map((item) => (
                      <tr key={item.id} className="hover:bg-teal-50/30 transition-colors">
                        <td className="py-2.5 px-3 text-center">
                          <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200 font-bold">
                            {item.gradeLevel}/{normalizeRoom(item.room) || item.room}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-gray-700">
                          {item.studentNumber}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-gray-900">
                          {item.studentName}
                        </td>
                        <td className="py-2.5 px-3 text-center text-gray-500">
                          {item.academicYear || '-'}/{item.semester || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center text-gray-400">
                          {item.importedAt || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteRosterStudent(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 hover:bg-red-600 hover:text-white text-red-600 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                            title="ลบรายชื่อนักเรียนคนนี้ออกจาก Sheet1"
                          >
                            <Trash2 size={12} />
                            <span>ลบ</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* TAB 1: ลบข้อมูลนักเรียนด้วยการค้นหาชื่อ */}
      {/* ---------------------------------------------------------------- */}
      {adminTab === 'students' && (
        <div className="bg-white/95 backdrop-blur-md rounded-3xl p-6 md:p-8 shadow-xl border border-white/60 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Users size={20} className="text-indigo-600" />
                ค้นหาและลบข้อมูลการส่งงานของนักเรียน
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                พิมพ์ชื่อ-นามสกุลเพื่อค้นหาและลบรายการส่งงานที่ไม่ถูกต้องหรือซ้ำซ้อน
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
              <select
                value={studentTeacherFilter}
                onChange={(e) => setStudentTeacherFilter(e.target.value)}
                className="px-3 py-2 bg-purple-50/70 border border-purple-200 rounded-xl text-xs font-semibold text-purple-950 focus:outline-none focus:ring-2 focus:ring-purple-400 cursor-pointer"
              >
                <option value="ALL">👩‍🏫 ครูผู้สอนทั้งหมด ({teachers.length} ท่าน)</option>
                {teachers.map(t => (
                  <option key={t.id} value={t.fullName}>
                    {t.fullName}
                  </option>
                ))}
              </select>

              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="พิมพ์ชื่อนักเรียน หรือเลขที่ เพื่อค้นหา..."
                  className="w-full pl-9 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {studentSearch && (
                  <button
                    onClick={() => setStudentSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="text-center py-12 text-gray-400 text-sm">
              ไม่พบข้อมูลนักเรียนที่ตรงกับคำค้นหา "{studentSearch}"
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 text-[11px] font-bold text-gray-600 uppercase border-b border-gray-200">
                    <th className="py-3 px-3 text-center w-14">เลขที่</th>
                    <th className="py-3 px-3">ชื่อ-นามสกุล นักเรียน</th>
                    <th className="py-3 px-3 text-center">ชั้น/ห้อง</th>
                    <th className="py-3 px-3">วิชาและชื่องาน</th>
                    <th className="py-3 px-3 text-center">คะแนน</th>
                    <th className="py-3 px-3 text-center">สถานะ</th>
                    <th className="py-3 px-3 text-center">วันที่ส่ง</th>
                    <th className="py-3 px-3 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {filteredSubmissions.map((s) => (
                    <tr key={s.id} className="hover:bg-red-50/20 transition-colors">
                      <td className="py-3 px-3 text-center font-bold text-gray-700">
                        {s.studentNumber}
                      </td>
                      <td className="py-3 px-3 font-semibold text-gray-900">
                        {s.studentName}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold">
                          {s.gradeLevel}/{s.room}
                        </span>
                      </td>
                      <td className="py-3 px-3 max-w-xs truncate" title={s.assignmentName}>
                        <div className="font-semibold text-indigo-700">{s.subjectCode} {s.subjectName}</div>
                        <div className="text-gray-600 truncate">{s.assignmentName}</div>
                      </td>
                      <td className="py-3 px-3 text-center font-bold">
                        {s.score !== null ? `${s.score}/${s.maxScore}` : `-/${s.maxScore}`}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          s.status === 'ตรวจแล้ว' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center text-gray-400">
                        {s.submittedAt}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => handleDeleteStudentSubmission(s)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-50 hover:bg-red-600 hover:text-white text-red-600 rounded-xl text-xs font-semibold transition-colors shadow-sm cursor-pointer"
                          title="ลบข้อมูลการส่งงานของนักเรียนนี้"
                        >
                          <Trash2 size={13} />
                          <span>ลบ</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* TAB 2: ลบข้อมูลครูผู้สอนด้วยการค้นหาชื่อ */}
      {/* ---------------------------------------------------------------- */}
      {adminTab === 'teachers' && (
        <div className="bg-white/95 backdrop-blur-md rounded-3xl p-6 md:p-8 shadow-xl border border-white/60 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <GraduationCap size={20} className="text-indigo-600" />
                ค้นหา ลบ และรีเซ็ต Username / Password ครูผู้สอน
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                ค้นหาชื่อครูเพื่อรีเซ็ต Username/Password ให้คุณครู หรือลบบัญชีออกจากระบบ 🌸
              </p>
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                value={teacherSearch}
                onChange={(e) => setTeacherSearch(e.target.value)}
                placeholder="พิมพ์ชื่อครู หรือ username..."
                className="w-full pl-9 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {teacherSearch && (
                <button
                  onClick={() => setTeacherSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {filteredTeachers.length === 0 ? (
            <div className="text-center py-12 text-gray-400 text-sm">
              ไม่พบข้อมูลครูผู้สอนที่ตรงกับคำค้นหา "{teacherSearch}"
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 text-[11px] font-bold text-gray-600 uppercase border-b border-gray-200">
                    <th className="py-3 px-4">ชื่อ-นามสกุล ครูผู้สอน</th>
                    <th className="py-3 px-4">กลุ่มสาระการเรียนรู้</th>
                    <th className="py-3 px-4 text-center">Username</th>
                    <th className="py-3 px-4 text-center">Password</th>
                    <th className="py-3 px-4 text-center">วันที่สมัคร</th>
                    <th className="py-3 px-4 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {filteredTeachers.map((t) => (
                    <tr key={t.id} className="hover:bg-purple-50/20 transition-colors">
                      <td className="py-3 px-4 font-bold text-gray-900">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
                          <span>{t.fullName}</span>
                          {t.resetRequested && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold border border-rose-200 animate-pulse w-fit" title={`ส่งคำขอเมื่อ ${t.resetRequestedAt || ''}`}>
                              <span>🔑</span>
                              <span>ขอรีเซ็ตรหัส</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-gray-600">
                        {t.department}
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-indigo-700 font-semibold">
                        {t.username}
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-gray-400">
                        ••••••
                      </td>
                      <td className="py-3 px-4 text-center text-gray-400">
                        {t.createdAt}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleResetTeacherCredentials(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-600 hover:text-white text-amber-800 rounded-xl text-xs font-semibold border border-amber-200/80 transition-colors shadow-xs cursor-pointer"
                            title="รีเซ็ต Username และ Password"
                          >
                            <KeyRound size={12} />
                            <span>รีเซ็ต User/Pass</span>
                          </button>
                          <button
                            onClick={() => handleDeleteTeacher(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-50 hover:bg-red-600 hover:text-white text-red-600 rounded-xl text-xs font-semibold transition-colors shadow-xs cursor-pointer"
                            title="ลบข้อมูลครูผู้สอนนี้"
                          >
                            <Trash2 size={12} />
                            <span>ลบ</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* TAB 3: ตั้งค่า Google Sheet & Apps Script */}
      {/* ---------------------------------------------------------------- */}
      {adminTab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Settings Form */}
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleSaveConfig}
              className="bg-white/95 backdrop-blur-md rounded-3xl p-6 md:p-7 shadow-xl border border-white/60 space-y-5"
            >
              <div className="border-b border-gray-100 pb-3 flex items-center gap-2">
                <Database className="text-indigo-600" size={20} />
                <h2 className="text-base font-bold text-gray-900">ข้อมูลการเชื่อมต่อ</h2>
              </div>

              {/* SHEET_ID */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1 flex items-center justify-between">
                  <span>Google Sheet ID (SHEET_ID)</span>
                  {sheetId && (
                    <a
                      href={`https://docs.google.com/spreadsheets/d/${sheetId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 hover:underline flex items-center gap-0.5 text-[11px]"
                    >
                      เปิดชีต <ExternalLink size={11} />
                    </a>
                  )}
                </label>
                <input
                  type="text"
                  value={sheetId}
                  onChange={(e) => setSheetId(e.target.value)}
                  placeholder="เช่น 15IU9xIXFHbzmMcnOMWPZwSWlWlryRxpPimYCCCNUijc"
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  ดูได้จาก URL ของชีต ระหว่าง /d/ และ /edit
                </p>
              </div>

              {/* Script Web App URL */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Web App URL (URL : XXX)
                </label>
                <input
                  type="url"
                  value={scriptUrl}
                  onChange={(e) => setScriptUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  ได้หลังจากกด Deploy &gt; Web app (Who has access: Anyone)
                </p>
              </div>

              {/* Last Synced */}
              {sheetConfig.lastSyncedAt && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between">
                  <span>ซิงค์ข้อมูลล่าสุด:</span>
                  <span className="font-bold">{sheetConfig.lastSyncedAt}</span>
                </div>
              )}

              {/* Buttons */}
              <div className="pt-2 space-y-2.5">
                <button
                  type="submit"
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-200 flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <Server size={15} />
                  บันทึกการตั้งค่า
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={testingPing}
                    className="py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                  >
                    <RefreshCw size={13} className={testingPing ? 'animate-spin' : ''} />
                    ทดสอบเชื่อมต่อ
                  </button>

                  <button
                    type="button"
                    onClick={onTriggerSync}
                    className="py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                  >
                    <Database size={13} />
                    ซิงค์ดึงข้อมูลสด
                  </button>
                </div>
              </div>
            </form>

            {/* Quick Guide */}
            <div className="bg-white/95 backdrop-blur-md rounded-3xl p-6 shadow-xl border border-white/60 space-y-3">
              <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                <HelpCircle size={15} className="text-indigo-600" />
                ขั้นตอนการติดตั้ง Google Sheet & Apps Script
              </h3>
              <ol className="text-xs text-gray-600 space-y-2 list-decimal list-inside leading-relaxed">
                <li>เปิด Google Sheet ที่ต้องการเก็บข้อมูล</li>
                <li>ไปที่เมนู <strong>ส่วนขยาย (Extensions)</strong> &gt; <strong>Apps Script</strong></li>
                <li>คัดลอกโค้ด GS จากกล่องด้านขวา แล้ววางแทนที่โค้ดเดิมทั้งหมด</li>
                <li>กดปุ่ม <strong>Deploy (การทำให้ใช้งานได้)</strong> &gt; <strong>New deployment</strong></li>
                <li>เลือกประเภท <strong>Web app</strong></li>
                <li>ตั้งค่า Who has access เป็น <strong>Anyone (ทุกคน)</strong></li>
                <li>คัดลอก Web App URL มาใส่ในช่องด้านบนแล้วกดบันทึก</li>
              </ol>
            </div>
          </div>

          {/* Right: Google Apps Script Code Viewer */}
          <div className="lg:col-span-7">
            <div className="bg-white/95 backdrop-blur-md rounded-3xl p-6 shadow-xl border border-white/60 space-y-4 flex flex-col h-full">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2">
                  <FileCode className="text-indigo-600" size={20} />
                  <div>
                    <h3 className="text-base font-bold text-gray-900">
                      โค้ด Google Apps Script (GS)
                    </h3>
                    <p className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                      <Sparkles size={12} /> สร้างหน้า Sheet อัตโนมัติ (Sheet1 รายชื่อนักเรียนเป็นห้อง, Submissions, Teachers, Assignments, Subjects)
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleCopyCode}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer ${
                    copied
                      ? 'bg-emerald-600 text-white'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200'
                  }`}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'คัดลอกแล้ว!' : 'คัดลอกโค้ด GS'}</span>
                </button>
              </div>

              <div className="flex-1 min-h-[480px] bg-gray-900 rounded-2xl p-4 overflow-auto border border-gray-800 text-gray-100 font-mono text-xs leading-relaxed">
                <pre>{GOOGLE_APPS_SCRIPT_CODE}</pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
