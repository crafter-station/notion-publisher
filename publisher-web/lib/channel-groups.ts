// Display groups for the "+ more channels" menu.
// Families are the SSOT; this file re-exports them for the composer menu.

import {
  CHANNEL_FAMILIES,
  familyForChannel,
  type ChannelFamily,
} from './channel-families';

export const CHANNEL_MENU_GROUPS = CHANNEL_FAMILIES;

export type ChannelMenuGroup = ChannelFamily;

export function channelMenuGroup(channelId: string): ChannelMenuGroup {
  return familyForChannel(channelId);
}
