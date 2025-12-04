// Configuración de horarios de trabajo
export const WORK_HOURS = {
  start: 9, // 9 AM
  end: 17, // 5 PM
  slotDuration: 60, // Duración de cada slot en minutos (1 hora)
}

export type TimeSlot = {
  time: string // Formato "HH:MM"
  datetime: Date
  available: boolean
}

export type DayAvailability = {
  date: string // Formato "YYYY-MM-DD"
  slots: TimeSlot[]
  isWorkingDay?: boolean // Indica si el artista trabaja este día
  isUnavailable?: boolean // Indica si esta fecha específica está marcada como no disponible
}

/**
 * Genera todos los slots de tiempo para un día específico
 */
export function generateTimeSlots(date: Date, startHour?: number, endHour?: number): TimeSlot[] {
  const slots: TimeSlot[] = []
  const year = date.getFullYear()
  const month = date.getMonth()
  const day = date.getDate()

  const start = startHour !== null && startHour !== undefined ? startHour : WORK_HOURS.start
  const end = endHour !== null && endHour !== undefined ? endHour : WORK_HOURS.end

  for (let hour = start; hour < end; hour++) {
    const slotDate = new Date(year, month, day, hour, 0, 0)
    const timeString = `${hour.toString().padStart(2, '0')}:00`

    slots.push({
      time: timeString,
      datetime: slotDate,
      available: true, // Por defecto disponible
    })
  }

  return slots
}

/**
 * Verifica si un slot específico está ocupado por una reserva
 */
export function isSlotOccupied(
  slotDate: Date,
  bookings: Array<{ booking_date: string; duration_minutes?: number }>,
  defaultDurationHours: number = 2
): boolean {
  for (const booking of bookings) {
    const bookingStart = new Date(booking.booking_date)
    // Convertir duration_minutes a horas, o usar defaultDurationHours si no está disponible
    const bookingDurationHours = booking.duration_minutes 
      ? booking.duration_minutes / 60 
      : defaultDurationHours
    const bookingEnd = new Date(bookingStart.getTime() + bookingDurationHours * 60 * 60 * 1000)

    // El slot está ocupado si cae dentro del rango de la reserva
    if (slotDate >= bookingStart && slotDate < bookingEnd) {
      return true
    }
  }

  return false
}

/**
 * Verifica si un slot ya pasó (está en el pasado)
 */
export function isSlotInPast(slotDate: Date): boolean {
  return slotDate < new Date()
}

/**
 * Obtiene la configuración de disponibilidad para un día de la semana específico
 */
function getDaySchedule(
  dayOfWeek: number,
  weeklySchedule: Array<{
    day_of_week: number
    is_available: boolean
    start_time: string
    end_time: string
  }>
): { is_available: boolean; start_time: string; end_time: string } | null {
  if (!weeklySchedule || weeklySchedule.length === 0) {
    // Si no hay schedule, usar valores por defecto
    return {
      is_available: true,
      start_time: '09:00:00',
      end_time: '18:00:00',
    }
  }

  const daySchedule = weeklySchedule.find((s) => s.day_of_week === dayOfWeek)
  
  if (!daySchedule) {
    // Si no hay configuración para este día, asumir no disponible
    return {
      is_available: false,
      start_time: '09:00:00',
      end_time: '18:00:00',
    }
  }

  return {
    is_available: daySchedule.is_available,
    start_time: daySchedule.start_time,
    end_time: daySchedule.end_time,
  }
}

/**
 * Convierte un string de tiempo "HH:MM:SS" a número de hora
 */
function timeStringToHour(timeString: string): number {
  const [hours] = timeString.split(':').map(Number)
  return hours
}

/**
 * Calcula la disponibilidad para un rango de días usando el horario semanal del artista
 */
export function calculateAvailability(
  startDate: Date,
  daysCount: number,
  bookings: Array<{ booking_date: string; payment_status: string; duration_minutes?: number }>,
  defaultDurationHours: number = 2,
  weeklySchedule: Array<{
    day_of_week: number
    is_available: boolean
    start_time: string
    end_time: string
  }> = []
): DayAvailability[] {
  const availability: DayAvailability[] = []

  // Filtrar solo reservas confirmadas o pendientes
  const activeBookings = bookings.filter(
    (b) => b.payment_status === 'paid' || b.payment_status === 'pending'
  )

  for (let i = 0; i < daysCount; i++) {
    const currentDate = new Date(startDate)
    currentDate.setDate(startDate.getDate() + i)

    // Obtener el día de la semana (0 = Domingo, 1 = Lunes, ..., 6 = Sábado)
    const dayOfWeek = currentDate.getDay()

    // Obtener la configuración de disponibilidad para este día
    const daySchedule = getDaySchedule(dayOfWeek, weeklySchedule)

    // Crear string de fecha en formato YYYY-MM-DD usando componentes locales
    const year = currentDate.getFullYear()
    const month = String(currentDate.getMonth() + 1).padStart(2, '0')
    const day = String(currentDate.getDate()).padStart(2, '0')
    const dateString = `${year}-${month}-${day}`

    // Si el artista no trabaja este día, no generar slots
    if (!daySchedule || !daySchedule.is_available) {
      availability.push({
        date: dateString,
        slots: [], // Sin slots disponibles
        isWorkingDay: false,
        isUnavailable: false,
      })
      continue
    }

    // Convertir start_time y end_time a horas numéricas
    const startHour = timeStringToHour(daySchedule.start_time)
    const endHour = timeStringToHour(daySchedule.end_time)

    // Generar slots con las horas del horario del artista
    const slots = generateTimeSlots(currentDate, startHour, endHour)

    // Marcar slots como no disponibles según las reservas
    const slotsWithAvailability = slots.map((slot) => ({
      ...slot,
      available:
        !isSlotInPast(slot.datetime) && !isSlotOccupied(slot.datetime, activeBookings, defaultDurationHours),
    }))

    availability.push({
      date: dateString,
      slots: slotsWithAvailability,
      isWorkingDay: true,
      isUnavailable: false,
    })
  }

  return availability
}

/**
 * Formatea una fecha para mostrar en español
 */
export function formatDateSpanish(date: Date): string {
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date)
}

/**
 * Obtiene el nombre del día de la semana
 */
export function getDayName(date: Date): string {
  return new Intl.DateTimeFormat('es-MX', { weekday: 'short' }).format(date)
}

/**
 * Verifica si una fecha es fin de semana
 */
export function isWeekend(date: Date): boolean {
  const day = date.getDay()
  return day === 0 || day === 6 // Domingo o Sábado
}
