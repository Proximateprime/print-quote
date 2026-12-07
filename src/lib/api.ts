import { GALLERY_BUCKET, LOGOS_BUCKET, MODELS_BUCKET, SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from './supabase'
import type { Order, OrderInsert, OrderStatus, Shop, ShopInput } from './types'
import { validateImageFile } from './validate'

export const LOGO_MAX_BYTES = 1 * 1024 * 1024
export const LOGO_ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp']
export const GALLERY_MAX_BYTES = 2 * 1024 * 1024
export const GALLERY_ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp']
export const GALLERY_MAX_IMAGES = 8

export class ApiError extends Error {
  friendly: string
  constructor(message: string, friendly?: string) {
    super(message)
    this.friendly = friendly ?? message
  }
}

/** The pq_orders_before_insert trigger raises 'rate_limited: ...' when an IP exceeds 10/hour. */
function toFriendlyOrderError(message: string): string {
  if (message.startsWith('rate_limited:')) {
    return 'Too many quote requests from your network in the last hour. Please try again later.'
  }
  if (message.toLowerCase().includes('invalid file path')) {
    return 'Something went wrong preparing your upload. Please try again.'
  }
  return 'Your request could not be submitted. Please check your details and try again.'
}

// ---------------------------------------------------------------------------
// Shops
// ---------------------------------------------------------------------------

export async function getShopBySlug(slug: string): Promise<Shop | null> {
  const { data, error } = await supabase
    .from('pq_shops')
    .select('*')
    .eq('slug', slug)
    .eq('is_published', true)
    .maybeSingle()
  if (error) throw new ApiError(error.message, 'Could not load this shop right now.')
  return (data as Shop) ?? null
}

export async function getMyShop(ownerId: string): Promise<Shop | null> {
  const { data, error } = await supabase.from('pq_shops').select('*').eq('owner_id', ownerId).maybeSingle()
  if (error) throw new ApiError(error.message, 'Could not load your shop right now.')
  return (data as Shop) ?? null
}

/** Returns true if the slug is free (or belongs to excludeShopId, e.g. the shop's own current slug). */
export async function isSlugAvailable(slug: string, excludeShopId?: string): Promise<boolean> {
  const { data, error } = await supabase.from('pq_shops').select('id').eq('slug', slug).maybeSingle()
  if (error) throw new ApiError(error.message, 'Could not check slug availability.')
  if (!data) return true
  return excludeShopId != null && data.id === excludeShopId
}

export async function createShop(input: ShopInput): Promise<Shop> {
  const { data, error } = await supabase.from('pq_shops').insert(input).select().single()
  if (error) throw new ApiError(error.message, describeShopWriteError(error.message))
  return data as Shop
}

export async function updateShop(id: string, patch: Partial<ShopInput>): Promise<Shop> {
  const { data, error } = await supabase.from('pq_shops').update(patch).eq('id', id).select().single()
  if (error) throw new ApiError(error.message, describeShopWriteError(error.message))
  return data as Shop
}

function describeShopWriteError(message: string): string {
  if (message.includes('duplicate key') && message.includes('slug')) {
    return 'That link name is already taken. Please choose another.'
  }
  if (message.includes('check constraint') || message.includes('violates')) {
    return 'Some values are out of the allowed range. Please review the form and try again.'
  }
  return 'Could not save your shop settings. Please try again.'
}

export async function uploadLogo(file: File, userId: string): Promise<string> {
  const checkError = validateImageFile(file, LOGO_MAX_BYTES, LOGO_ALLOWED_TYPES)
  if (checkError) throw new ApiError(checkError, checkError)
  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png'
  const path = `${userId}/logo-${Date.now()}.${ext}`
  const { error } = await supabase.storage.from(LOGOS_BUCKET).upload(path, file, {
    contentType: file.type || 'image/png',
    upsert: false,
  })
  if (error) throw new ApiError(error.message, 'Could not upload your logo. Please try a different image.')
  const { data } = supabase.storage.from(LOGOS_BUCKET).getPublicUrl(path)
  return data.publicUrl
}

/** Uploads a gallery photo for a shop, keyed by shop id per the pq-gallery storage policy. */
export async function uploadGalleryImage(file: File, shopId: string): Promise<string> {
  const checkError = validateImageFile(file, GALLERY_MAX_BYTES, GALLERY_ALLOWED_TYPES)
  if (checkError) throw new ApiError(checkError, checkError)
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
  const path = `${shopId}/gallery-${Date.now()}.${ext}`
  const { error } = await supabase.storage.from(GALLERY_BUCKET).upload(path, file, {
    contentType: file.type || 'image/jpeg',
    upsert: false,
  })
  if (error) throw new ApiError(error.message, 'Could not upload this photo. Please try a different image.')
  const { data } = supabase.storage.from(GALLERY_BUCKET).getPublicUrl(path)
  return data.publicUrl
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

/**
 * Uploads via a raw XHR request to the Storage REST endpoint (instead of supabase-js) purely to
 * get real byte-level upload progress, which supabase-js v2's fetch-based client does not expose.
 */
/** Ten minutes: generous for a 50 MB file on a slow connection, but never an endless spinner. */
const UPLOAD_TIMEOUT_MS = 10 * 60 * 1000

export function uploadFailureMessage(status: number): string {
  if (status === 413) return 'This file is bigger than the upload limit. Try a smaller file, or export it as 3MF, which is usually smaller.'
  if (status === 409) return 'This upload already exists. Please refresh the page and try again.'
  if (status === 401 || status === 403) return 'This shop is not accepting uploads right now. Please contact the seller directly.'
  return 'Could not upload your file. Please check your connection and try again.'
}

export function uploadModelFileWithProgress(
  file: File | Blob,
  shopId: string,
  orderId: string,
  safeFileName: string,
  onProgress?: (fraction: number) => void,
): Promise<string> {
  const path = `${shopId}/${orderId}/${safeFileName}`
  const encodedPath = path
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')
  const url = `${SUPABASE_URL}/storage/v1/object/${MODELS_BUCKET}/${encodedPath}`

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url, true)
    xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY)
    xhr.setRequestHeader('Authorization', `Bearer ${SUPABASE_ANON_KEY}`)
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1)
        resolve(path)
      } else {
        reject(new ApiError(`upload failed: ${xhr.status} ${xhr.responseText}`, uploadFailureMessage(xhr.status)))
      }
    }
    xhr.onerror = () => reject(new ApiError('network error during upload', 'Network error while uploading. Please check your connection and try again.'))
    // Without these a stalled or cancelled upload left the button spinning forever.
    xhr.onabort = () => reject(new ApiError('upload aborted', 'The upload was interrupted. Please try again.'))
    xhr.ontimeout = () => reject(new ApiError('upload timed out', 'The upload took too long. Check your connection and try again.'))
    xhr.timeout = UPLOAD_TIMEOUT_MS
    xhr.send(file)
  })
}

/** Inserts without .select() (return=minimal) — anon cannot read pq_orders back per RLS. */
export async function insertOrder(order: OrderInsert): Promise<void> {
  const { error } = await supabase.from('pq_orders').insert(order)
  if (error) throw new ApiError(error.message, toFriendlyOrderError(error.message))
}

export async function getOrders(shopId: string): Promise<Order[]> {
  const { data, error } = await supabase
    .from('pq_orders')
    .select('*')
    .eq('shop_id', shopId)
    .order('created_at', { ascending: false })
  if (error) throw new ApiError(error.message, 'Could not load your inbox right now.')
  return (data as Order[]) ?? []
}

export async function updateOrder(
  id: string,
  patch: Partial<Pick<Order, 'status' | 'quoted_price' | 'seller_notes'>>,
): Promise<Order> {
  const { data, error } = await supabase.from('pq_orders').update(patch).eq('id', id).select().single()
  if (error) throw new ApiError(error.message, 'Could not update this order. Please try again.')
  return data as Order
}

export async function setOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  return updateOrder(id, { status })
}

/** Pass downloadAs to make the link save the file under that name; the download attribute is ignored across origins. */
export async function getModelSignedUrl(path: string, expiresInSeconds = 300, downloadAs?: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(MODELS_BUCKET)
    .createSignedUrl(path, expiresInSeconds, downloadAs ? { download: downloadAs } : undefined)
  if (error) throw new ApiError(error.message, 'Could not create a download link for this file.')
  return data.signedUrl
}

export async function deleteOrder(order: Pick<Order, 'id' | 'file_path'>): Promise<void> {
  // Best-effort file cleanup first; the order row is still removed even if this fails, rather than blocking the user.
  await supabase.storage.from(MODELS_BUCKET).remove([order.file_path])
  const { error } = await supabase.from('pq_orders').delete().eq('id', order.id)
  if (error) throw new ApiError(error.message, 'Could not delete this order. Please try again.')
}
