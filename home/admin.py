from django.contrib import admin
from .models import CommunityHubSettings, MemberTestimonial


@admin.register(CommunityHubSettings)
class CommunityHubSettingsAdmin(admin.ModelAdmin):
    fieldsets = (
        ('Community links', {'fields': ('telegram_url', 'discord_url', 'discord_joining_fee', 'discord_fee_currency', 'tiktok_url', 'facebook_url')}),
        ('Broker partnership (optional)', {'fields': ('broker_name', 'broker_url', 'broker_disclosure', 'broker_features')}),
        ('Publishing', {'fields': ('is_published',)}),
    )

    def has_add_permission(self, request):
        return not CommunityHubSettings.objects.exists()


@admin.register(MemberTestimonial)
class MemberTestimonialAdmin(admin.ModelAdmin):
    list_display = ('name', 'location', 'display_order', 'is_published')
    list_editable = ('display_order', 'is_published')
    search_fields = ('name', 'location', 'quote')
    list_filter = ('is_published',)
