namespace BluetoothDevice;

public struct RowerData
{
	public byte rowingState;

	public byte strokeState;

	public uint strokeDistance;

	public double driveLen;

	public double driveTime;

	public ushort powerRaw;

	public double pace;

	public byte spm;

	public bool isDataResetRequired;

	public int strokeCount;

	public void Initialize()
	{
		rowingState = 0;
		strokeState = 0;
		driveLen = 0.0;
		driveTime = 0.0;
		powerRaw = 0;
		pace = 0.0;
		spm = 0;
		strokeCount = 0;
		isDataResetRequired = false;
	}
}
