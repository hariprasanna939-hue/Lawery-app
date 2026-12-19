import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  Modal,
  TextInput,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronLeft,
  FileText,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  DRAFT_TEMPLATE_STARTERS,
  draftsService,
} from '@/services/drafts.service';
import { reportsService } from '@/services/reports.service';
import { DraftCategory, LegalDraftRecord } from '@/types';
import { colors, spacing, typography, radii, shadows } from '@/theme';

const CATEGORIES: DraftCategory[] = [
  'Interlocutory Application',
  'Affidavit',
  'Notice',
  'Petition',
  'Written Statement',
  'Application',
  'Other',
];

export default function DraftsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [editorVisible, setEditorVisible] = useState(false);
  const [editingDraft, setEditingDraft] = useState<LegalDraftRecord | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DraftCategory>('Interlocutory Application');
  const [caseNumber, setCaseNumber] = useState('');
  const [content, setContent] = useState('');

  const {
    data: drafts = [],
    isLoading,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['legal-drafts'],
    queryFn: () => draftsService.getDrafts(),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingDraft) {
        await draftsService.updateDraft(editingDraft.id, {
          title,
          category,
          content,
        });
      } else {
        await draftsService.createDraft({
          title,
          category,
          content,
          caseNumber,
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['legal-drafts'] });
      setEditorVisible(false);
      setEditingDraft(null);
      Alert.alert(
        'Draft Saved',
        'Saved to your legal drafts workspace. Please review thoroughly before filing.'
      );
    },
    onError: (err: Error) => Alert.alert('Save Failed', err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => draftsService.deleteDraft(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['legal-drafts'] }),
  });

  const openFromStarter = (starter: (typeof DRAFT_TEMPLATE_STARTERS)[number]) => {
    setEditingDraft(null);
    setTitle(starter.title);
    setCategory(starter.category);
    setCaseNumber('');
    setContent(starter.body);
    setEditorVisible(true);
  };

  const openExisting = (draft: LegalDraftRecord) => {
    setEditingDraft(draft);
    setTitle(draft.title);
    setCategory(draft.category);
    setCaseNumber(draft.caseNumber || '');
    setContent(draft.content);
    setEditorVisible(true);
  };

  const handleShareDraft = async (draft: LegalDraftRecord) => {
    try {
      const html = reportsService.buildHtmlDocument(
        draft.title,
        `${draft.category}${draft.caseNumber ? ` · ${draft.caseNumber}` : ''} (ADVOCATE REVIEW REQUIRED)`,
        [[draft.content]],
        ['Draft Text']
      );
      await reportsService.shareHtmlReport(
        `${draft.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.html`,
        html
      );
    } catch (err) {
      Alert.alert(
        'Share Failed',
        err instanceof Error ? err.message : 'Unable to export draft.'
      );
    }
  };

  if (isLoading) {
    return (
      <ScreenContainer withTopInset>
        <LoadingState message="Loading legal drafts..." />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer withTopInset>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <ChevronLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.topTitleCol}>
          <Text style={styles.topKicker}>DOCUMENT WORKSPACE</Text>
          <Text style={styles.topTitle}>Legal Drafts</Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            setEditingDraft(null);
            setTitle('');
            setCategory('Application');
            setCaseNumber('');
            setContent('');
            setEditorVisible(true);
          }}
          style={styles.addBtn}
        >
          <Plus size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Advocate Review Notice */}
      <View style={styles.disclaimerBanner}>
        <AlertTriangle size={16} color={colors.warningForeground} />
        <Text style={styles.disclaimerText}>
          Editable templates only. Advocate review & statutory verification are
          mandatory before court filing.
        </Text>
      </View>

      {/* Editable Template Starters */}
      <Text style={styles.sectionLabel}>TEMPLATE STARTERS</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.templatesScroll}
        contentContainerStyle={{ gap: 10, paddingRight: spacing.md }}
      >
        {DRAFT_TEMPLATE_STARTERS.map((tpl) => (
          <TouchableOpacity
            key={tpl.id}
            activeOpacity={0.8}
            onPress={() => openFromStarter(tpl)}
            style={styles.templateCard}
          >
            <Text style={styles.templateCat}>{tpl.category.toUpperCase()}</Text>
            <Text style={styles.templateTitle} numberOfLines={2}>
              {tpl.title}
            </Text>
            <Text style={styles.templateDesc} numberOfLines={2}>
              {tpl.description}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={styles.sectionLabel}>SAVED DRAFTS ({drafts.length})</Text>

      <FlatList
        data={drafts}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
            }}
            colors={[colors.primaryDark]}
          />
        }
        ListEmptyComponent={
          <EmptyState
            title="No Saved Drafts"
            description="Start from a template above or tap + to compose a new draft."
          />
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => openExisting(item)}
            style={styles.draftCard}
          >
            <View style={styles.draftIcon}>
              <FileText size={18} color={colors.primaryDark} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.draftTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.draftMeta} numberOfLines={1}>
                {item.category}
                {item.caseNumber ? ` · ${item.caseNumber}` : ''}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => handleShareDraft(item)}
              style={styles.actionCircle}
            >
              <Share2 size={14} color={colors.primaryDark} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => deleteMutation.mutate(item.id)}
              style={[styles.actionCircle, { backgroundColor: '#FEF2F2' }]}
            >
              <Trash2 size={14} color={colors.danger} />
            </TouchableOpacity>
          </TouchableOpacity>
        )}
      />

      {/* Draft Editor Modal */}
      <Modal visible={editorVisible} animationType="slide">
        <ScreenContainer withTopInset scrollable>
          <View style={styles.topBar}>
            <TouchableOpacity
              onPress={() => setEditorVisible(false)}
              style={styles.iconBtn}
            >
              <X size={20} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.topTitle}>
              {editingDraft ? 'Edit Draft' : 'New Legal Draft'}
            </Text>
            <View style={{ width: 40 }} />
          </View>

          <Input
            label="Draft Title *"
            placeholder="e.g. I.A. for Interim Stay"
            value={title}
            onChangeText={setTitle}
          />
          <Input
            label="Case Number (Optional)"
            placeholder="e.g. WP/2026/104"
            value={caseNumber}
            onChangeText={setCaseNumber}
          />

          <Text style={styles.fieldLabel}>Category</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, marginBottom: spacing.md }}
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[styles.catPill, active && styles.catPillActive]}
                >
                  <Text style={[styles.catText, active && styles.catTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={styles.fieldLabel}>Draft Content *</Text>
          <TextInput
            value={content}
            onChangeText={setContent}
            multiline
            textAlignVertical="top"
            placeholder="Compose your legal draft..."
            placeholderTextColor={colors.textTertiary}
            style={styles.editorInput}
          />

          <View style={{ marginTop: spacing.md, marginBottom: spacing.xl }}>
            <Button
              title={saveMutation.isPending ? 'Saving...' : 'Save Draft'}
              isLoading={saveMutation.isPending}
              onPress={() => {
                if (!title.trim() || !content.trim()) {
                  Alert.alert('Required', 'Title and draft content are required.');
                  return;
                }
                saveMutation.mutate();
              }}
            />
          </View>
        </ScreenContainer>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleCol: { flex: 1, alignItems: 'center' },
  topKicker: {
    fontSize: 9.5,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 1,
  },
  topTitle: {
    fontSize: 18,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclaimerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.warningLight,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: radii.md,
    padding: spacing.sm + 2,
    marginBottom: spacing.md,
  },
  disclaimerText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: typography.fontMedium,
    color: colors.warningForeground,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 1,
    marginBottom: spacing.xs + 2,
  },
  templatesScroll: {
    maxHeight: 132,
    marginBottom: spacing.md,
  },
  templateCard: {
    width: 205,
    backgroundColor: colors.primaryDark,
    borderRadius: radii.lg,
    padding: spacing.md,
    justifyContent: 'space-between',
  },
  templateCat: {
    fontSize: 9,
    fontFamily: typography.fontBold,
    color: colors.lavenderMuted,
    letterSpacing: 0.7,
  },
  templateTitle: {
    fontSize: 13.5,
    fontFamily: typography.fontBold,
    color: '#FFFFFF',
    marginVertical: 4,
  },
  templateDesc: {
    fontSize: 11,
    fontFamily: typography.fontRegular,
    color: colors.lavenderSoft,
  },
  draftCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  draftIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftTitle: {
    fontSize: 14,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  draftMeta: {
    fontSize: 11.5,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 2,
  },
  actionCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
    marginBottom: 6,
  },
  catPill: {
    paddingHorizontal: 12,
    height: 32,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  catPillActive: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  catText: {
    fontSize: 12,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  catTextActive: {
    color: '#FFFFFF',
    fontFamily: typography.fontSemiBold,
  },
  editorInput: {
    minHeight: 260,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.md,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.textPrimary,
    fontFamily: typography.fontRegular,
  },
});
