// The signature always covers the exact text sent to the client, including
// the format marker. Decode only after the envelope has been authenticated.
import {deflateRawSync,inflateRawSync} from 'node:zlib'
const maxBytes=65536
export function encodePayload(data){
  const json=Buffer.from(JSON.stringify(data))
  if(json.length>maxBytes)throw Error('Profile payload too large')
  const plain=json.toString('base64url')
  // Leave room for a dot and the existing 43-character signature.
  if(plain.length<=1656)return plain
  return 'z1_'+deflateRawSync(json).toString('base64url')
}
export function decodePayload(text){
  const compressed=text.startsWith('z1_')
  const bytes=Buffer.from(compressed?text.slice(3):text,'base64url')
  return JSON.parse((compressed?inflateRawSync(bytes,{maxOutputLength:maxBytes}):bytes).toString())
}
