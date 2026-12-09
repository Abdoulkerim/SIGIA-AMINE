'use client'

import { useMemo, useState } from 'react'

type SchoolYear = { id: string; name: string; is_current: boolean }
type AcademicPeriod = { id: string; name: string; school_year_id: string; is_closed: boolean }
type TahfizLevel = { id: string; name: string; name_fr: string | null; code: string }
type Surah = { id: number; name_fr: string | null; name_ar: string }
type Teacher = { id: string; first_name: string; last_name: string }
type Responsibility = { level_id: string; surah_id: number; teacher_id: string }

export function TahfizAssessmentFields({
  years,
  periods,
  levels,
  surahs,
  teachers,
  responsibilities,
  initialYearId,
}: {
  years: SchoolYear[]
  periods: AcademicPeriod[]
  levels: TahfizLevel[]
  surahs: Surah[]
  teachers: Teacher[]
  responsibilities: Responsibility[]
  initialYearId: string
}) {
  const [schoolYearId, setSchoolYearId] = useState(initialYearId)
  const [periodId, setPeriodId] = useState('')
  const [levelId, setLevelId] = useState('')
  const [surahId, setSurahId] = useState('')
  const [teacherId, setTeacherId] = useState('')

  const availablePeriods = useMemo(
    () => periods.filter(period => period.school_year_id === schoolYearId && !period.is_closed),
    [periods, schoolYearId],
  )
  const responsibleTeacherIds = new Set(
    responsibilities
      .filter(item => item.level_id === levelId && String(item.surah_id) === surahId)
      .map(item => item.teacher_id),
  )
  const availableTeachers = teachers.filter(teacher => responsibleTeacherIds.has(teacher.id))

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
          setLevelId('')
          setSurahId('')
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
      <span className="label">Classe / Niveau Tahfiz</span>
      <select
        className="select"
        name="levelId"
        value={levelId}
        onChange={event => {
          setLevelId(event.target.value)
          setTeacherId('')
        }}
        required
      >
        <option value="">{levels.length ? 'Choisir un niveau Tahfiz' : 'Aucun niveau Tahfiz actif disponible'}</option>
        {levels.map(level => (
          <option key={level.id} value={level.id}>
            {level.name_fr ? `${level.name_fr} / ` : ''}{level.name} ({level.code})
          </option>
        ))}
      </select>
    </label>
    <label className="field">
      <span className="label">Matière / sourate</span>
      <select
        className="select"
        name="surahId"
        value={surahId}
        onChange={event => {
          setSurahId(event.target.value)
          setTeacherId('')
        }}
        required
      >
        <option value="">Sélectionner une sourate</option>
        {surahs.map(surah => (
          <option key={surah.id} value={surah.id}>
            {surah.name_fr ?? `Sourate ${surah.id}`} — {surah.name_ar}
          </option>
        ))}
      </select>
      <span className="field-hint">La sourate choisie sert de matière pour l’évaluation Tahfiz.</span>
    </label>
    <label className="field">
      <span className="label">Enseignant responsable Tahfiz</span>
      <select
        className="select"
        name="teacherId"
        value={teacherId}
        onChange={event => setTeacherId(event.target.value)}
        required
        disabled={!levelId || !surahId}
      >
        <option value="">{availableTeachers.length ? 'Choisir l’enseignant responsable' : 'Aucun enseignant affecté à cette sourate et ce niveau'}</option>
        {availableTeachers.map(teacher => (
          <option key={teacher.id} value={teacher.id}>
            {teacher.last_name} {teacher.first_name}
          </option>
        ))}
      </select>
    </label>
  </>
}
