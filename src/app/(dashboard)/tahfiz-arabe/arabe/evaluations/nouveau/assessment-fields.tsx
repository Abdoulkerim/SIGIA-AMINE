'use client'

import { useMemo, useState } from 'react'

type SchoolYear = { id: string; name: string; is_current: boolean }
type AcademicPeriod = { id: string; name: string; school_year_id: string; is_closed: boolean }
type SchoolClass = { id: string; name: string; code: string; school_year_id: string }
type Subject = { id: string; name: string; code: string }
type Teacher = { id: string; first_name: string; last_name: string; employee_number: string }
type Assignment = {
  school_year_id: string
  class_id: string
  subject_id: string
  teacher_id: string
}

export function ArabicAssessmentFields({
  years,
  periods,
  classes,
  subjects,
  teachers,
  assignments,
  initialYearId,
}: {
  years: SchoolYear[]
  periods: AcademicPeriod[]
  classes: SchoolClass[]
  subjects: Subject[]
  teachers: Teacher[]
  assignments: Assignment[]
  initialYearId: string
}) {
  const [schoolYearId, setSchoolYearId] = useState(initialYearId)
  const [periodId, setPeriodId] = useState('')
  const [classId, setClassId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [teacherId, setTeacherId] = useState('')

  const availablePeriods = useMemo(
    () => periods.filter(period => period.school_year_id === schoolYearId && !period.is_closed),
    [periods, schoolYearId],
  )
  const availableClasses = useMemo(
    () => classes.filter(item => item.school_year_id === schoolYearId),
    [classes, schoolYearId],
  )
  const availableSubjects = useMemo(() => {
    const assignedSubjectIds = new Set(assignments
      .filter(item => item.school_year_id === schoolYearId && item.class_id === classId)
      .map(item => item.subject_id))
    return subjects.filter(item => assignedSubjectIds.has(item.id))
  }, [assignments, classId, schoolYearId, subjects])
  const availableTeachers = useMemo(() => {
    const assignedTeacherIds = new Set(assignments
      .filter(item => item.school_year_id === schoolYearId
        && item.class_id === classId
        && item.subject_id === subjectId)
      .map(item => item.teacher_id))
    return teachers.filter(item => assignedTeacherIds.has(item.id))
  }, [assignments, classId, schoolYearId, subjectId, teachers])

  return <>
    <label className="field">
      <span className="label">Année scolaire</span>
      <select
        className="select"
        name="schoolYearId"
        value={schoolYearId}
        onChange={event => {
          setSchoolYearId(event.target.value)
          setPeriodId('')
          setClassId('')
          setSubjectId('')
          setTeacherId('')
        }}
        required
      >
        <option value="">Choisir une année</option>
        {years.map(year => <option key={year.id} value={year.id}>{year.name}</option>)}
      </select>
    </label>
    <label className="field">
      <span className="label">Période</span>
      <select
        className="select"
        name="periodId"
        value={periodId}
        onChange={event => setPeriodId(event.target.value)}
        required
        disabled={!schoolYearId || !availablePeriods.length}
      >
        <option value="">{availablePeriods.length ? 'Choisir une période' : 'Aucune période ouverte pour cette année'}</option>
        {availablePeriods.map(period => <option key={period.id} value={period.id}>{period.name}</option>)}
      </select>
    </label>
    <label className="field">
      <span className="label">Classe</span>
      <select
        className="select"
        name="classId"
        value={classId}
        onChange={event => {
          setClassId(event.target.value)
          setSubjectId('')
          setTeacherId('')
        }}
        required
      >
        <option value="">{availableClasses.length ? 'Choisir une classe' : 'Aucune classe disponible pour cette année'}</option>
        {availableClasses.map(item => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
      </select>
    </label>
    <label className="field">
      <span className="label">Matière</span>
      <select
        className="select"
        name="subjectId"
        value={subjectId}
        onChange={event => {
          setSubjectId(event.target.value)
          setTeacherId('')
        }}
        required
        disabled={!classId}
      >
        <option value="">{availableSubjects.length ? 'Sélectionner' : 'Aucune matière Arabe affectée à cette classe'}</option>
        {availableSubjects.map(item => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
      </select>
    </label>
    <label className="field">
      <span className="label">Enseignant</span>
      <select
        className="select"
        name="teacherId"
        value={teacherId}
        onChange={event => setTeacherId(event.target.value)}
        required
        disabled={!subjectId}
      >
        <option value="">{availableTeachers.length ? 'Sélectionner' : 'Aucun enseignant affecté'}</option>
        {availableTeachers.map(item => <option key={item.id} value={item.id}>{item.last_name} {item.first_name} ({item.employee_number})</option>)}
      </select>
    </label>
  </>
}
