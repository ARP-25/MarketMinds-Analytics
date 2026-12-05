from django.core.exceptions import ValidationError
from django.db import models


class CommunityHubSettings(models.Model):
    """Admin-managed public community and broker links. Configure one active record."""
    telegram_url = models.URLField(blank=True)
    discord_url = models.URLField(blank=True)
    discord_joining_fee = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    discord_fee_currency = models.CharField(max_length=8, default='KES')
    tiktok_url = models.URLField(blank=True)
    facebook_url = models.URLField(blank=True, help_text='Paste the official Facebook page URL shown on the poster.')
    broker_name = models.CharField(max_length=120, blank=True)
    broker_url = models.URLField(blank=True)
    broker_disclosure = models.TextField(blank=True)
    broker_features = models.TextField(blank=True, help_text='One feature per line. Avoid unverified claims.')
    is_published = models.BooleanField(default=False)

    class Meta:
        verbose_name = 'Community and partner settings'
        verbose_name_plural = 'Community and partner settings'

    def clean(self):
        if self.pk is None and CommunityHubSettings.objects.exists():
            raise ValidationError('Only one Community and partner settings record is allowed. Edit the existing record.')

    def save(self, *args, **kwargs):
        if CommunityHubSettings.objects.exclude(pk=self.pk).exists():
            raise ValidationError('Only one Community and partner settings record is allowed. Edit the existing record.')
        super().save(*args, **kwargs)

    def __str__(self):
        return 'Community and partner settings'


class MemberTestimonial(models.Model):
    name = models.CharField(max_length=100)
    location = models.CharField(max_length=100, blank=True)
    quote = models.TextField()
    display_order = models.PositiveIntegerField(default=0)
    is_published = models.BooleanField(default=False)

    class Meta:
        ordering = ('display_order', 'id')
        verbose_name = 'Member testimonial'
        verbose_name_plural = 'Member testimonials'

    def __str__(self):
        return self.name
