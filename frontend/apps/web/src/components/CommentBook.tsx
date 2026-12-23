import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { Comment, CommentTarget } from '../types/trip'
import { useTripStore } from '../store/useTripStore'
import { getTraveller, useSignedInId } from '../store/selectors'
import { addItem, changeItem, markItem, removeItem } from '../store/useTripData'
import { isTripAdmin, type SavedTrip } from '../store/useTripsStore'
import { personFrom, type Person } from './ui/Avatar'

/** Where a comment thread gets its comments: the demo's store, or one of your own trips. */
interface CommentBook {
  comments: Comment[]
  me: string
  person: (id: string) => Person
  canRemove: (comment: Comment) => boolean
  add: (targetType: CommentTarget, targetId: string, text: string) => void
  edit: (comment: Comment, text: string) => void
  remove: (comment: Comment) => void
  react: (comment: Comment, emoji: string) => void
}

const Book = createContext<CommentBook | null>(null)

/** The demo's comments, unless the page sits inside `TripComments`. */
export function useCommentBook(): CommentBook {
  const store = useTripStore()
  const me = useSignedInId()
  const yours = useContext(Book)
  return (
    yours ?? {
      comments: store.comments,
      me,
      person: getTraveller,
      canRemove: (comment) => comment.authorId === me,
      add: store.addComment,
      edit: ({ id }, text) => store.editComment(id, text),
      remove: ({ id }) => store.removeComment(id),
      react: ({ id }, emoji) => store.toggleReaction(id, emoji),
    }
  )
}

export function useThread(targetType: CommentTarget, targetId: string): Comment[] {
  const { comments } = useCommentBook()
  return useMemo(
    () =>
      comments
        .filter((c) => c.targetType === targetType && c.targetId === targetId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [comments, targetType, targetId],
  )
}

/** The comments of a trip the server keeps. Like a WhatsApp group, an admin can delete any. */
export function TripComments({
  trip,
  comments,
  children,
}: {
  trip: SavedTrip
  comments: Comment[]
  children: ReactNode
}) {
  const me = trip.you ?? ''
  const admin = isTripAdmin(trip)
  const book: CommentBook = {
    comments,
    me,
    person: (id) => personFrom(trip.members?.find((m) => m.id === id) ?? { id, name: 'Someone' }),
    canRemove: (comment) => admin || comment.authorId === me,
    add: (targetType, targetId, text) => {
      if (!text.trim()) return
      addItem('comments', trip.id, {
        targetType,
        targetId,
        authorId: me,
        text: text.trim(),
        createdAt: new Date().toISOString(),
        reactions: {},
      })
    },
    edit: (comment, text) => {
      if (text.trim())
        changeItem('comments', trip.id, {
          ...comment,
          text: text.trim(),
          editedAt: new Date().toISOString(),
        })
    },
    remove: (comment) => removeItem('comments', trip.id, comment),
    react: (comment, emoji) =>
      markItem('comments', trip.id, comment, {
        by: me,
        emoji,
        on: !comment.reactions[emoji]?.includes(me),
      }),
  }
  return <Book.Provider value={book}>{children}</Book.Provider>
}
