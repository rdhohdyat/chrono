import { EventClickArg, EventContentArg, EventDropArg } from '@fullcalendar/core'
import idLocale from '@fullcalendar/core/locales/id'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin, { DateClickArg, DropArg, EventReceiveArg } from '@fullcalendar/interaction'
import listPlugin from '@fullcalendar/list'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import { Check, Film } from 'lucide-react'
import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react'
import { ContentPost, PlatformConfig } from '../../types'
import { findBestSlotOnDate, formatTimeID, getStatusMeta, toMediaUrl } from '../../utils/media'

export interface ContentCalendarHandle {
  goToday: () => void
  goPrev: () => void
  goNext: () => void
}

interface ContentCalendarProps {
  posts: ContentPost[]
  platforms: PlatformConfig[]
  autoScheduleSlots: string[]
  onSelectPost: (post: ContentPost) => void
  onDateClick: (date: Date) => void
  onMovePost: (postId: string, newDate: Date) => void
  onDropInboxFolder: (folderPath: string, dropDate: Date) => void
}

export const ContentCalendar = forwardRef<ContentCalendarHandle, ContentCalendarProps>(
  function ContentCalendar(
    { posts, platforms, autoScheduleSlots, onSelectPost, onDateClick, onMovePost, onDropInboxFolder },
    ref
  ) {
    const calendarRef = useRef<FullCalendar | null>(null)

    useImperativeHandle(ref, () => ({
      goToday: () => calendarRef.current?.getApi().today(),
      goPrev: () => calendarRef.current?.getApi().prev(),
      goNext: () => calendarRef.current?.getApi().next()
    }))

    const events = useMemo(
      () =>
        posts.map((post) => ({
          id: post.id,
          title: post.title,
          start: post.scheduledAt,
          allDay: false,
          extendedProps: { post }
        })),
      [posts]
    )

    const handleEventClick = (arg: EventClickArg): void => {
      const post = arg.event.extendedProps.post as ContentPost | undefined
      if (post) {
        onSelectPost(post)
      }
    }

    const handleDateClick = (arg: DateClickArg): void => {
      const clicked = arg.allDay
        ? findBestSlotOnDate(new Date(arg.date), posts, autoScheduleSlots)
        : new Date(arg.date)
      onDateClick(clicked)
    }

    const handleEventDrop = (arg: EventDropArg): void => {
      const post = arg.event.extendedProps.post as ContentPost | undefined
      const nextStart = arg.event.start
      if (!post || !nextStart) {
        arg.revert()
        return
      }

      const updatedDate = new Date(nextStart)
      if (arg.view.type === 'dayGridMonth') {
        const original = new Date(post.scheduledAt)
        updatedDate.setHours(original.getHours(), original.getMinutes(), 0, 0)
      }
      onMovePost(post.id, updatedDate)
    }

    const handleExternalDrop = (info: DropArg): void => {
      const folderPath = info.draggedEl.getAttribute('data-folder-path')
      if (!folderPath) return

      const dropDate = info.allDay
        ? findBestSlotOnDate(new Date(info.date), posts, autoScheduleSlots)
        : new Date(info.date)
      onDropInboxFolder(folderPath, dropDate)
    }

    const handleEventReceive = (info: EventReceiveArg): void => {
      info.event.remove()
    }

    const renderEventContent = (eventInfo: EventContentArg) => {
      const post = eventInfo.event.extendedProps.post as ContentPost | undefined
      if (!post) return null

      const statusMeta = getStatusMeta(post.status)
      const enabledPlatforms = platforms.filter((p) => post.platforms[p.id]?.enabled)
      const isListView = eventInfo.view.type.startsWith('list')
      const thumbUrl = post.thumbnailPath ? toMediaUrl(post.thumbnailPath) : ''

      if (isListView) {
        return (
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="flex min-w-0 items-center gap-2.5">
              {thumbUrl ? (
                <img
                  src={thumbUrl}
                  alt=""
                  width={28}
                  height={28}
                  className="h-7 w-7 shrink-0 rounded border border-rule object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: statusMeta.dot }}
                />
              )}
              <span className="truncate font-semibold text-ink">{post.title}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="flex items-center gap-1.5">
                {enabledPlatforms.map((platform) => {
                  const isPosted = post.platforms[platform.id]?.posted
                  return (
                    <span
                      key={platform.id}
                      className="inline-flex items-center gap-1 rounded border border-rule bg-ivory px-1.5 py-0.5 text-[11px] font-medium text-ink"
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: platform.color }}
                      />
                      {platform.name}
                      {isPosted && (
                        <Check className="h-3 w-3 text-[#166534]" aria-label="Sudah dipost" />
                      )}
                    </span>
                  )
                })}
              </div>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.bg} ${statusMeta.text} ${statusMeta.border}`}
              >
                {statusMeta.label}
              </span>
            </div>
          </div>
        )
      }

      return (
        <div
          className={`flex w-full items-center gap-1.5 overflow-hidden rounded border px-1.5 py-1 transition hover:border-ink ${statusMeta.bg} ${statusMeta.border}`}
        >
          {thumbUrl && (
            <img
              src={thumbUrl}
              alt=""
              width={24}
              height={24}
              className="h-6 w-6 shrink-0 rounded-[3px] border border-rule object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span
                className={`inline-flex items-center gap-1 font-mono text-[10.5px] font-bold tabular-nums ${statusMeta.text}`}
              >
                {formatTimeID(post.scheduledAt)}
                {post.status === 'posted' && <Check className="h-2.5 w-2.5" aria-label="Posted" />}
                {!thumbUrl && post.videoPath && <Film className="h-2.5 w-2.5" aria-hidden="true" />}
              </span>
              {enabledPlatforms.length > 0 && (
                <div className="flex items-center gap-1">
                  {enabledPlatforms.map((platform) => {
                    const isPosted = post.platforms[platform.id]?.posted
                    return (
                      <span
                        key={platform.id}
                        title={`${platform.name}${isPosted ? ' (Sudah dipost)' : ''}`}
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: platform.color,
                          opacity: isPosted ? 0.35 : 1
                        }}
                      />
                    )
                  })}
                </div>
              )}
            </div>
            <div className="truncate text-[11.5px] font-semibold leading-snug text-ink">
              {post.title}
            </div>
          </div>
        </div>
      )
    }

    return (
      <section
        id="main-calendar"
        tabIndex={-1}
        aria-label="Kalender jadwal konten"
        className="flex h-full flex-1 flex-col overflow-hidden bg-paper p-4 focus:outline-none"
      >
        <div className="flex-1 overflow-hidden rounded-lg border border-rule bg-ivory p-4">
          <FullCalendar
            ref={calendarRef}
            plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            locale={idLocale}
            height="100%"
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek'
            }}
            buttonText={{
              today: 'Hari Ini',
              month: 'Bulan',
              week: 'Minggu',
              day: 'Hari',
              list: 'Agenda'
            }}
            editable={true}
            droppable={true}
            selectable={false}
            dayMaxEvents={3}
            eventDisplay="block"
            slotMinTime="05:00:00"
            slotMaxTime="24:00:00"
            nowIndicator={true}
            events={events}
            eventContent={renderEventContent}
            eventClick={handleEventClick}
            dateClick={handleDateClick}
            eventDrop={handleEventDrop}
            drop={handleExternalDrop}
            eventReceive={handleEventReceive}
          />
        </div>
      </section>
    )
  }
)
