import { ApiError } from './api'
import { supabase } from './supabase'

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/i
const MESSAGE_MAX = 2000

export interface FeedbackInput {
  message: string
  email?: string | null
  name?: string | null
  page?: string | null
}

export type FeedbackErrors = Record<string, string>

export function validateFeedback(input: Pick<FeedbackInput, 'message' | 'email' | 'name'>): FeedbackErrors {
  const errors: FeedbackErrors = {}
  const message = input.message?.trim() ?? ''
  if (message.length === 0) {
    errors.message = 'Tell me what you need.'
  } else if (message.length > MESSAGE_MAX) {
    errors.message = `Message must be ${MESSAGE_MAX} characters or fewer.`
  }
  if (input.email && (input.email.length > 254 || !EMAIL_PATTERN.test(input.email))) {
    errors.email = 'Enter a valid email address, or leave it blank.'
  }
  if (input.name && input.name.length > 100) {
    errors.name = 'Name must be 100 characters or fewer.'
  }
  return errors
}

/** Posts to the shared app_feedback table (see supabase/migrations/0005_app_feedback.sql). Never emails anyone. */
export async function submitFeedback(input: FeedbackInput): Promise<void> {
  const { error } = await supabase.from('app_feedback').insert({
    app: 'quotedrop',
    message: input.message.trim(),
    email: input.email?.trim() || null,
    name: input.name?.trim() || null,
    page: input.page || null,
  })
  if (error) throw new ApiError(error.message, "That didn't send. Try again in a minute.")
}
